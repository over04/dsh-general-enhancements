interface DshPreviewText {type: 'text'; text: string}
interface DshPreviewResult {parts: DshPreviewText[]; failed: boolean; variants: Map<number, string[]>}
interface DshPreviewSession {source: DshToolEventSource; results: Map<string, DshPreviewResult>; unsubscribe(): void}
interface DshPreviewDecoration {node: HTMLDivElement; lines?: string[]}

window.__ModuleLoader__.load({
  id: 'dsh-general-enhancements',
  chunk: 'client.toolpreview.js',
  factory() {
    const chatSelector = '[data-conversation-content][data-conversation-session]'
    const hiddenSelector = '[hidden], [aria-hidden="true"], [inert], [data-turn-process-hidden="true"]'
    const callSelector = '[data-chat-call-id]'
    const summarySelector = '[data-variant][data-state], [data-program-call][data-state]'
    const marker = 'data-dsh-general-tool-preview'
    const previewSelector = '[' + marker + ']'
    const shellMarker = /^(?:\(no output\)|\[stderr\]|\[(?:exit code:|killed by signal:|timed out after |stopped:|output truncated;|still running after |sandbox denied[^\]]*|sandbox escalation[^\]]*)[^\]]*\])$/i
    const errorLine = /\b(?:[\w]*error|exception|fatal|failed|failure|denied|not found|timed out|no such)\b|(?:错误|异常|失败|拒绝|找不到|超时)/i
    const stackLine = /^(?:at\s|File ".+", line \d|Traceback \(most recent call last\):)/

    function isDshPreviewText(part: unknown): part is DshPreviewText {
      return typeof part === 'object' && part !== null && 'type' in part && part.type === 'text'
        && 'text' in part && typeof part.text === 'string'
    }

    function clean(text: string) {
      return text.replace(/(?:\x1b\]|\x9d)[^\x07\x1b]*(?:\x07|\x1b\\)|(?:\x1b\[|\x9b)[0-?]*[ -/]*[@-~]|\x1b[@-_]/g, '')
        .replace(/\r\n?/g, '\n')
        .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, '')
    }

    function excerpt(text: string, tail: boolean) {
      // Bound the preview work on huge tool outputs and avoid showing a sliced line as a whole line.
      const limit = 32768
      if (text.length <= limit) return text
      let part = tail ? text.slice(-limit) : text.slice(0, limit)
      const newline = tail ? part.search(/[\r\n]/) : Math.max(part.lastIndexOf('\r'), part.lastIndexOf('\n'))
      if (newline === -1) return text.slice(0, 512)
      part = tail ? part.slice(newline + 1) : part.slice(0, newline)
      return part
    }

    function previewLines(content: readonly DshPreviewText[], failed: boolean, shell: boolean) {
      const lines: string[] = []
      let first: string | undefined
      let diagnostic: string | undefined
      let stderr: string | undefined
      let stderrDiagnostic: string | undefined
      let inStderr = false
      for (const part of failed ? content : [...content].reverse()) {
        if (part?.type !== 'text' || typeof part.text !== 'string') continue
        const body = clean(excerpt(part.text, !failed))
        const source = body.split('\n')
        if (!failed) source.reverse()
        for (const raw of source) {
          const line = raw.trim()
          if (shell && line === '[stderr]') inStderr = true
          if (!line || (shell && shellMarker.test(line))) continue
          if (failed) {
            if (stackLine.test(line)) continue
            first ??= line
            if (errorLine.test(line)) {
              if (!shell) return [cap(line)]
              if (inStderr) stderrDiagnostic ??= line
              else diagnostic ??= line
            }
            if (inStderr) stderr ??= line
          } else {
            lines.push(cap(line))
            if (lines.length === 3) return lines.reverse()
          }
        }
      }
      if (!failed) return lines.reverse()
      const best = stderrDiagnostic || stderr || diagnostic || first
      return best ? [cap(best)] : []
    }

    function cap(line: string) {
      // Do not leave a lone UTF-16 high surrogate when clipping a long line.
      return line.length > 220 ? line.slice(0, 219).replace(/[\ud800-\udbff]$/, '') + '…' : line
    }

    function ingest(results: Map<string, DshPreviewResult>, entries: readonly DshToolEventEntry[]) {
      let changed = false
      for (const { event } of entries) {
        const data = event?.data
        if (!data) continue
        let key: string | undefined, content: unknown, failed: boolean
        if (event.type === 'tool/result') {
          key = data.message?.source?.callId
          content = data.message?.content
          failed = data.message?.isError === true
        } else if (event.type === 'tool/ptc-dispatch') {
          key = data.subCallId
          content = data.content
          failed = data.isError === true
        } else continue
        if (key == null) continue
        changed = true
        const parts = Array.isArray(content) ? content.filter((part: unknown): part is DshPreviewText => isDshPreviewText(part) && !!part.text) : []
        // Structured errors are native result data, not arguments or presentation text.
        if (failed && !parts.length && typeof data.error?.reason === 'string' && data.error.reason)
          parts.push({ type: 'text', text: data.error.reason })
        if (parts.length) results.set(String(key), { parts, failed, variants: new Map() })
        else results.delete(String(key))
      }
      return changed
    }

    function summaryFor(call: Element) {
      for (const summary of call.querySelectorAll(summarySelector)) {
        if (summary.closest(callSelector) !== call || summary.closest('[data-current-subcall]')) continue
        const disclosure = summary.matches('[data-sample="bash"]')
          ? summary.matches('[aria-expanded]')
          : !!summary.querySelector('[data-disclosure-header] [aria-expanded]')
        if (disclosure) return summary
      }
      return null
    }

    function collapsed(summary: Element) {
      return !summary.matches('[aria-expanded="true"]') && !summary.querySelector('[data-open], [data-disclosure-header] [aria-expanded="true"]')
    }

    function isPreviewMutation(record: MutationRecord) {
      if (record.type !== 'childList') return false
      if (record.target instanceof Element && record.target.closest(previewSelector)) return true
      const nodes = [...record.addedNodes, ...record.removedNodes]
      return nodes.length > 0 && nodes.every(node => node instanceof Element && node.matches(previewSelector))
    }

    function mount(sessions: DshToolSessions) {
      if (!sessions?.binding) return () => {}
      const tracked = new Map<string, DshPreviewSession>()
      const previews = new Map<Element, DshPreviewDecoration>()
      const style = document.createElement('style')
      style.textContent = `
        ${previewSelector} {
          min-inline-size: 0;
          margin-inline: 1.55rem .35rem;
          padding-block: 0 .15rem;
          color: inherit;
          opacity: .64;
          font-family: var(--dsw-font-mono, var(--ds-font-family-code, ui-monospace, monospace));
          font-size: .77em;
          line-height: 1.3;
          user-select: text;
        }
        ${previewSelector} > span {
          display: block;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: pre;
        }
      `
      ;(document.head || document.documentElement).append(style)
      let frame: number | null = null
      let dead = false

      function schedule() {
        if (!dead && frame === null) frame = window.requestAnimationFrame(reconcile)
      }

      function track(id: string, source: DshToolEventSource) {
        const entry: DshPreviewSession = { source, results: new Map(), unsubscribe: () => {} }
        ingest(entry.results, source.getSnapshot().entries || [])
        entry.unsubscribe = source.subscribe(() => {
          const snapshot = source.getSnapshot()
          if (snapshot.change?.kind === 'append' || snapshot.change?.kind === 'prepend') {
            if (!ingest(entry.results, snapshot.change.entries || [])) return
          }
          else if (snapshot.change?.kind === 'replace') {
            entry.results.clear()
            ingest(entry.results, snapshot.entries || [])
          } else return
          schedule()
        })
        tracked.set(id, entry)
        return entry
      }

      function reconcile() {
        frame = null
        const active = new Set<string>()
        const render = new Set<Element>()
        for (const chat of document.querySelectorAll(chatSelector)) {
          if (chat.closest(hiddenSelector)) continue
          const id = chat.getAttribute('data-conversation-session')
          if (!id) continue
          const source = sessions.binding(id)?.eventSource
          if (!source?.getSnapshot || !source.subscribe) continue
          active.add(id)
          let entry = tracked.get(id)
          if (entry?.source !== source) {
            entry?.unsubscribe()
            entry = track(id, source)
          }
          for (const call of chat.querySelectorAll(callSelector)) {
            if (call.closest(chatSelector) !== chat || call.closest(hiddenSelector)) continue
            const callId = call.getAttribute('data-chat-call-id')
            if (callId === null) continue
            const result = entry.results.get(callId)
            if (!result) continue
            const summary = summaryFor(call)
            if (!summary || !collapsed(summary)) continue
            const rowState = summary.getAttribute('data-state')
            if (rowState !== 'ok' && rowState !== 'error' && rowState !== 'stopped') continue
            const shell = summary.matches('[data-sample="bash"], [data-variant="bash"]')
            const failed = rowState === 'error' || result.failed
            const variant = Number(shell) * 2 + Number(failed)
            let lines = result.variants.get(variant)
            if (!lines) {
              lines = previewLines(result.parts, failed, shell)
              result.variants.set(variant, lines)
            }
            if (!lines.length) continue
            render.add(summary)
            let existing = previews.get(summary)
            if (!existing) {
              const node = document.createElement('div')
              node.setAttribute(marker, '')
              existing = { node }
              previews.set(summary, existing)
            }
            if (existing.node.previousElementSibling !== summary) summary.after(existing.node)
            if (existing.lines !== lines) {
              existing.lines = lines
              existing.node.replaceChildren(...lines.map(line => {
                const item = document.createElement('span')
                item.textContent = line
                return item
              }))
            }
          }
        }
        for (const [id, entry] of tracked) if (!active.has(id)) {
          entry.unsubscribe()
          tracked.delete(id)
        }
        for (const [summary, preview] of previews) if (!render.has(summary)) {
          preview.node.remove()
          previews.delete(summary)
        }
      }

      const observer = new MutationObserver(records => {
        if (records.some(record => !isPreviewMutation(record))) schedule()
      })
      observer.observe(document.documentElement, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['data-conversation-session', 'data-chat-call-id', 'data-state', 'data-open', 'aria-expanded', 'hidden', 'aria-hidden', 'inert', 'data-turn-process-hidden'],
      })
      schedule()
      return () => {
        dead = true
        observer.disconnect()
        if (frame !== null) window.cancelAnimationFrame(frame)
        for (const entry of tracked.values()) entry.unsubscribe()
        for (const { node } of previews.values()) node.remove()
        tracked.clear()
        previews.clear()
        style.remove()
      }
    }

    return { mount }
  },
})


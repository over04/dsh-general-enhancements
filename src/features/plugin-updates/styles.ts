export const css = `
[data-dsh-general-installed-updates]{display:inline-flex;flex:none}
.dge-updates-modal[role=dialog]{
  --dge-line:color-mix(in srgb,var(--dsw-alias-label-primary) 11%,transparent);
  --dge-muted:color-mix(in srgb,var(--dsw-alias-label-primary) 73%,var(--dsw-alias-bg-layer-2));
  --dge-warn:var(--dsw-alias-state-warn-primary,#ee9600);
  --dge-accent:var(--dsw-alias-state-business-primary,#4676df);
  container-type:inline-size;width:min(536px,100%);max-height:100%;padding:0;gap:0;
  color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.5
}
.dge-updates-head,.dge-updates-body,.dge-updates-actions{--gutter:22px;min-width:0;padding-inline:var(--gutter)}
.dge-updates-head,.dge-updates-actions{display:flex;flex:none;gap:8px;align-items:center}
.dge-updates-head{padding-block:14px;border-bottom:1px solid var(--dge-line)}
.dge-updates-mark{display:grid;place-items:center;flex:none;width:30px;height:30px;margin-inline-end:2px;border-radius:9px;color:var(--dge-accent);background:color-mix(in srgb,var(--dge-accent) 11%,transparent)}
.dge-updates-head h2{margin:0 auto 0 0;font-size:17px;font-weight:650;line-height:24px;overflow-wrap:anywhere}
.dge-updates-head .dge-force{height:32px;font-size:13px;gap:6px;font-weight:500;flex:none}
.dge-updates-head .dge-updates-close{width:32px;height:32px;padding:0;margin-inline-end:-6px;flex:none;color:var(--dge-muted)}
.dge-updates-body{min-height:0;overflow:auto;overscroll-behavior:contain;padding-block:6px 10px}
.dge-updates-body:last-child{padding-bottom:12px}
.dge-updates-actions{padding-block:14px;flex-wrap:wrap;justify-content:flex-end;border-top:1px solid var(--dge-line)}
.dge-updates-actions>label{margin-inline-end:auto}
.dge-updates-actions button,.dge-updates-modal .dge-detail{max-width:100%;white-space:normal;height:auto;min-height:34px}
.dge-updates-modal :is(input,button):focus-visible{outline:2px solid var(--dge-accent);outline-offset:2px}
.dge-updates-list{margin:0;padding:0;list-style:none}
.dge-updates-row{display:flex;gap:6px 12px;flex-wrap:wrap;align-items:center;justify-content:space-between;min-width:0}
.dge-updates-row+.dge-updates-row{border-top:1px solid var(--dge-line)}
.dge-updates-check{box-sizing:border-box;display:flex;gap:12px;align-items:center;min-width:0;cursor:pointer;font-size:14px;min-height:36px}
.dge-updates-check input{flex:none;accent-color:var(--dsw-alias-label-primary);width:17px;height:17px;margin:0;appearance:auto}
.dge-updates-row .dge-updates-check{padding:12px 8px;margin-inline:-8px;min-height:56px;flex:1;border-radius:10px}
.dge-updates-check:has(input:disabled){cursor:default}
@media(hover:hover){.dge-updates-row .dge-updates-check:has(input:enabled):hover{background:var(--dsw-alias-interactive-bg-hover)}}
.dge-updates-main{flex:1;display:flex;align-items:center;gap:3px 12px;flex-wrap:wrap;min-width:0}
.dge-updates-name{flex:1 1 128px;min-width:0;font-size:14px;font-weight:550;overflow-wrap:anywhere}
.dge-updates-version{display:flex;gap:6px;align-items:center;max-width:100%;color:var(--dge-muted);font-variant-numeric:tabular-nums;font-size:13px;overflow-wrap:anywhere;min-width:0}
.dge-updates-version b{font-weight:600;color:var(--dsw-alias-label-primary)}
.dge-updates-version svg{flex:none}
.dge-updates-main small{flex-basis:100%;font-size:12px;color:var(--dge-muted);overflow-wrap:anywhere}
.dge-updates-job{padding:12px 0}
.dge-updates-job .dge-updates-main{flex:1 1 140px;align-items:flex-start;flex-direction:column}
.dge-updates-job .dge-updates-name{flex:auto;max-width:100%}
.dge-updates-row [data-tone]{font-size:12px;line-height:20px;white-space:normal;overflow-wrap:anywhere}
.dge-updates-modal .dge-updates-row [data-tone=warning]{color:color-mix(in srgb,var(--dge-warn) 44%,var(--dsw-alias-label-primary))}
.dge-updates-modal .dge-updates-row [data-tone=success]{color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 62%,var(--dsw-alias-label-primary))}
.dge-updates-summary{margin:10px 0 4px;font-size:13px;font-weight:500;overflow-wrap:anywhere}
.dge-updates-progress{position:sticky;top:-6px;background:var(--dsw-alias-bg-layer-2);font-size:14px;padding:12px 0;z-index:1}
.dge-updates-progress [role=status]{display:flex;align-items:baseline;justify-content:space-between;gap:14px;font-weight:550}
.dge-updates-progress [role=status] span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dge-updates-progress [role=status] span+span{flex:none;font-size:13px;font-weight:500;font-variant-numeric:tabular-nums;color:var(--dge-muted)}
.dge-task-icon{flex:none;display:grid;place-items:center;background:color-mix(in srgb,currentColor 10%,transparent);width:32px;height:32px;border-radius:50%;color:var(--dge-muted)}
.dge-task-icon[data-tone=info]{color:var(--dge-accent)}
@keyframes dge-updates-spin{to{transform:rotate(1turn)}}
@media(prefers-reduced-motion:no-preference){.dge-task-icon[data-tone=info] svg,.dge-force:disabled svg{animation:dge-updates-spin 1.5s linear infinite}}
.dge-updates-meter{display:flex;height:5px;margin-top:10px;contain:strict;overflow:hidden;border-radius:5px;background:var(--dge-line)}
.dge-updates-fill{background:var(--dge-accent);border-radius:inherit}
.dge-updates-activity{flex:1;overflow:hidden}
.dge-updates-activity::after{content:'';display:block;width:42%;height:100%;border-radius:5px;
  background:linear-gradient(90deg,transparent,var(--dge-accent),transparent);opacity:.75}
@keyframes dge-updates-sweep{from{transform:translateX(-100%)}to{transform:translateX(240%)}}
@media(prefers-reduced-motion:no-preference){
  .dge-updates-fill{transition:width .55s cubic-bezier(.22,.61,.36,1)}
  .dge-updates-activity::after{animation:dge-updates-sweep 1.65s ease-in-out infinite}
}
.dge-updates-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:14px;padding:24px 0 30px;font-size:15px;font-weight:550}
.dge-updates-empty svg{width:122px;height:auto}
.dge-updates-notice{display:flex;align-items:center;gap:10px;margin:12px 0 6px;padding:13px 14px;
  border-radius:12px;border:1px solid color-mix(in srgb,var(--dge-warn) 26%,transparent);
  background:color-mix(in srgb,var(--dge-warn) 9%,var(--dsw-alias-bg-layer-2))}
.dge-updates-notice>svg{flex:none;color:color-mix(in srgb,var(--dge-warn) 70%,var(--dsw-alias-label-primary))}
.dge-updates-notice>div{flex:1;min-width:0;overflow-wrap:anywhere}
.dge-updates-notice strong{display:block;font-size:14px;font-weight:600}
.dge-updates-notice [role=alert]>span{display:block;margin-top:2px;font-size:13px;color:var(--dge-muted)}
.dge-updates-notice button{flex:none;max-width:40%;font-size:13px;min-height:32px;height:auto;padding:5px 14px;font-weight:500;white-space:normal}
.dge-updates-issues{margin:12px 0 6px;border:1px solid color-mix(in srgb,var(--dge-warn) 32%,transparent);border-radius:12px;overflow:hidden}
.dge-updates-issues .dge-updates-notice{margin:0;border:0;border-radius:0}
.dge-updates-issues .dge-updates-list{padding-inline:14px;border-top:1px solid color-mix(in srgb,var(--dge-warn) 24%,transparent)}
.dge-updates-issue{display:grid;grid-template-columns:auto minmax(0,1fr) auto;padding:12px 0;gap:2px 10px}
.dge-updates-issue .dge-updates-glyph{grid-column:1;grid-row:1/3}
.dge-updates-issue .dge-updates-name{grid-column:2;grid-row:1}
.dge-updates-issue .dge-updates-version{grid-column:2;grid-row:2;font-size:12px}
.dge-updates-issue small{grid-column:2;font-size:12px;color:var(--dge-muted);overflow-wrap:anywhere}
.dge-updates-issue [data-tone]{grid-column:3;grid-row:1/3;justify-self:end;font-weight:550;max-width:105px;text-align:center}
.dge-updates-glyph{flex:none;display:grid;place-items:center;width:32px;height:32px;border-radius:9px;overflow:hidden;color:var(--dge-accent);background:color-mix(in srgb,currentColor 10%,transparent)}
.dge-updates-row:nth-child(3n+2) .dge-updates-glyph{color:color-mix(in srgb,#10b995 80%,var(--dsw-alias-label-primary))}
.dge-updates-row:nth-child(3n) .dge-updates-glyph{color:color-mix(in srgb,#9667ef 82%,var(--dsw-alias-label-primary))}
.dge-updates-glyph>*{grid-area:1/1}
.dge-updates-glyph img{width:32px;height:32px;object-fit:contain}
.dge-updates-glyph:has(img:not([hidden])){background:transparent}
.dge-updates-glyph:has(img:not([hidden])) svg{display:none}
@container(max-width:410px){
 .dge-updates-head,.dge-updates-body,.dge-updates-actions{--gutter:16px}
 .dge-updates-head{gap:4px;padding-block:10px}
 .dge-updates-head h2{font-size:16px}
 .dge-updates-head .dge-force{padding-inline:6px;font-size:12px}
 .dge-updates-job{column-gap:8px}
 .dge-updates-job .dge-updates-main{flex-basis:120px}
 .dge-updates-version{font-size:12px;gap:4px}
 .dge-updates-row .dge-updates-check{gap:9px}
 .dge-updates-notice{padding:12px 10px;gap:8px}
 .dge-updates-issues .dge-updates-list{padding-inline:10px}
 .dge-updates-issue{column-gap:8px}
 .dge-updates-issue .dge-updates-name{grid-column:2/-1}
 .dge-updates-issue [data-tone]{grid-row:2;max-width:82px;font-size:11px;line-height:17px;padding:1px 6px}
 .dge-updates-issue small{grid-column:2/-1}
 .dge-updates-issue .dge-updates-version{display:block}
 .dge-updates-notice button{padding-inline:10px}
 .dge-updates-row .dge-updates-main{flex-direction:column;align-items:flex-start;gap:2px}
 .dge-updates-main :is(.dge-updates-name,small){flex:auto;max-width:100%}
 .dge-updates-row .dge-updates-check,.dge-updates-issue{padding-block:10px}
 .dge-updates-actions{gap:6px;padding-block:10px}
 .dge-updates-actions button{padding-inline:10px}
}
@container(max-width:310px){
 .dge-updates-mark,.dge-updates-head .dge-force>span,.dge-task-icon{display:none}
 .dge-updates-notice>svg,.dge-updates-issue .dge-updates-glyph{display:none}
 .dge-updates-issue{grid-template-columns:minmax(0,1fr) auto}
 .dge-updates-issue .dge-updates-name,.dge-updates-issue small{grid-column:1/-1}
 .dge-updates-issue .dge-updates-version{grid-column:1}
 .dge-updates-issue [data-tone]{grid-column:2}
 .dge-updates-head h2{font-size:15px}
}
@container plugin-page-bar (width < 600px){[data-dsh-general-installed-updates] button{padding-inline:8px}[data-dsh-general-installed-updates] button>span:has(svg){display:none}}
@media(max-width:600px){[data-dsh-general-installed-updates] button>span:has(svg){display:none}[data-dsh-general-installed-updates] button{padding-inline:8px}}
@media(pointer:coarse){.dge-updates-actions .dge-updates-check,.dge-updates-actions button,.dge-updates-head button,.dge-updates-notice button{min-height:40px}.dge-updates-head .dge-updates-close{width:40px}}
@media(max-height:440px){.dge-updates-head,.dge-updates-actions{padding-block:6px}}
`

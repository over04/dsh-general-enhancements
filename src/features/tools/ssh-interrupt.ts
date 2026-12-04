import { randomBytes } from 'node:crypto'
import { object } from '../../shared/host.js'

export interface SshResult {
  success: boolean
  stdout: string
  exitCode?: number | null
}
export interface SshService {
  apiVersion: 1
  exec(alias: string, command: string, options: {timeoutMs?: number | undefined; signal?: AbortSignal}): Promise<SshResult>
}
export function isSshService(value: unknown): value is SshService {
  return object(value) && value.apiVersion === 1 && typeof value.exec === 'function'
}
export interface RemoteExecution {
  run(): Promise<SshResult>
  dispose(): void
  stop(): Promise<boolean>
}


const quote = (text: string) => "'" + text.replaceAll("'", "'\"'\"'") + "'"
const python = (script: string, ...args: string[]) => 'python3 -c ' + [script, ...args].map(quote).join(' ')
// This capability owns only the remote process group created for this call.
// The extra channel never sends a process-wide or account-wide kill.
const driver = String.raw`import fcntl, os, re, shutil, signal, stat, subprocess, sys, time
mode, nonce = sys.argv[1:3]
if not re.fullmatch('[0-9a-f]{32}', nonce): sys.exit(9)
base = '/tmp/.dsh-tool-' + nonce
os.umask(0o077)
if mode == 'clean' and not os.path.lexists(base): sys.exit(0)
try: os.mkdir(base, 0o700)
except FileExistsError: pass
info = os.lstat(base)
if not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077:
    sys.exit(9)
def put(name, value=''):
    with open(base+'/'+name, 'w') as f: f.write(value)
def has(name): return os.path.isfile(base+'/'+name)
def proc(pid):
    try:
        with open('/proc/%s/stat'%pid) as f: fields=f.read().rsplit(')',1)[1].split()
        return (fields[0], int(fields[2]), fields[19])
    except (OSError, ValueError, IndexError): return None
def group_alive(group):
    for pid in os.listdir('/proc'):
        if pid.isdecimal():
            p=proc(pid)
            if p and p[1]==group and p[0] not in ('Z','X'): return True
    return False
guard=open(base+'/lock', 'w')
fcntl.flock(guard,fcntl.LOCK_EX)
if mode == 'run':
    if has('cancel'):
        put('done'); sys.exit(125)
    proc_run=subprocess.Popen([os.environ.get('SHELL') or '/bin/sh','-c',sys.argv[3]],start_new_session=True)
    identity=proc(proc_run.pid)
    if identity: put('leader', '%d %s'%(proc_run.pid,identity[2]))
    fcntl.flock(guard,fcntl.LOCK_UN)
    status=proc_run.wait()
    fcntl.flock(guard,fcntl.LOCK_EX)
    put('done')
    sys.exit(status if status>=0 else 128-status)
if mode == 'clean':
    if has('done') or (has('cancel') and not has('leader')): shutil.rmtree(base)
    sys.exit(0)
if mode != 'stop': sys.exit(9)
if has('done'): sys.exit(3)
put('cancel')
try:
    with open(base+'/leader') as f: pid, stamp=f.read().split()
except FileNotFoundError:
    print('dsh-interrupted'); sys.exit(0)
pid=int(pid)
leader=proc(pid)
if not leader or leader[1]!=pid or leader[2]!=stamp:
    sys.exit(4)
try: os.killpg(pid, signal.SIGKILL)
except ProcessLookupError: sys.exit(4)
end=time.monotonic()+2.5
while group_alive(pid):
    if time.monotonic()>=end: sys.exit(5)
    time.sleep(.05)
print('dsh-interrupted')
`

export function makeSshInterrupt(ssh: SshService) {
  const supported = new Map<string, {promise: Promise<boolean>; at: number}>()
  return {
    async prepare(args: unknown, signal: AbortSignal): Promise<RemoteExecution | null> {
      if (!object(args) || typeof args.alias !== 'string' || typeof args.command !== 'string' || args.command.includes('\0') || signal.aborted ||
        (args.timeoutMs !== undefined && (typeof args.timeoutMs !== 'number' || !Number.isSafeInteger(args.timeoutMs)))) return null
      const {alias, command, timeoutMs} = args
      let capability = supported.get(alias)
      if (!capability || Date.now()-capability.at > 60_000) {
        const check = ssh.exec(alias, 'test -d /proc/self && command -v python3 >/dev/null', {timeoutMs:2500,signal})
          .then(result=>result.success, ()=>false)
        supported.set(alias, capability={promise:check,at:Date.now()})
        const oldest = supported.keys().next()
        if (supported.size > 64 && !oldest.done) supported.delete(oldest.value)
      }
      if (!await capability.promise || signal.aborted) return null
      const nonce = randomBytes(16).toString('hex')
      let pending: Promise<boolean> | undefined
      let finished = false
      return {
        async run() {
          const outcome = await ssh.exec(alias, python(driver,'run',nonce,command),{timeoutMs})
          finished = typeof outcome.exitCode === 'number'
          return outcome
        },
        dispose() {
          if (finished) void ssh.exec(alias,python(driver,'clean',nonce),{timeoutMs:4000}).catch(()=>{})
        },
        stop() {
          if (pending) return pending
          pending=ssh.exec(alias,python(driver,'stop',nonce),{timeoutMs:4500})
            .then(res=>res.success && res.stdout.trim()==='dsh-interrupted', ()=>false)
            .finally(()=>{pending=undefined})
          return pending
        },
      }
    },
  }
}

// Adapted from AccountFlow's read-only Codex CLI rate-limit check.
import { spawn } from 'node:child_process';
import readline from 'node:readline';

const child = spawn('cmd.exe', ['/d', '/c', 'codex.cmd app-server --stdio'], {
  windowsHide: true,
  stdio: ['pipe', 'pipe', 'ignore'],
});
const send = message => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
const timer = setTimeout(() => {
  process.exitCode = 2;
  child.kill();
}, 15000);
const stop = () => {
  clearTimeout(timer);
  child.stdin.end();
};
child.on('error', () => {
  clearTimeout(timer);
  process.exitCode = 2;
});
child.stdin.on('error', () => {});
readline.createInterface({ input: child.stdout }).on('line', line => {
  let response;
  try { response = JSON.parse(line); } catch { return; }
  if (response.id === 1) {
    send({ method: 'initialized' });
    send({ id: 2, method: 'account/rateLimits/read', params: { excludeResetCreditDetails: true } });
  }
  if (response.id !== 2) return;
  const account = response.result;
  const limit = account?.rateLimitsByLimitId?.codex ?? account?.rateLimits;
  if (!limit) {
    process.exitCode = 2;
  } else {
    const windows = [limit.primary, limit.secondary].filter(Boolean).map(window => ({
      used: window.usedPercent,
      reset: window.resetsAt ? new Date(window.resetsAt * 1000).toISOString() : null,
    }));
    console.log(JSON.stringify({ allowed: account.ordinaryUsageAllowed === true, windows }));
  }
  stop();
});
send({ id: 1, method: 'initialize', params: { clientInfo: { name: 'courtly_resume', title: 'COURTLY resume check', version: '1.0.0' } } });


import http from 'node:http';
import https from 'node:https';
import { mkdir, rename, writeFile, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

const gemini = process.env.ANTIGRAVITY_GEMINI_DIR || join(homedir(), '.gemini');
const snapshotPath = join(gemini, 'antigravity', 'sidecar_data', 'quota-badge', 'quota-status.json');
const temporaryPath = snapshotPath + '.quota-badge-' + process.pid + '.tmp';
const apiPath = '/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary';

function getQuotaSummary() {
  const address = process.env.ANTIGRAVITY_LS_ADDRESS?.trim();
  const authorization = process.env.ANTIGRAVITY_CSRF_TOKEN?.trim();
  if (!address || !authorization) throw new Error('Antigravity 未提供本机额度服务参数');
  const server = new URL(address.includes('://') ? address : 'http://' + address);
  if (!['http:', 'https:'].includes(server.protocol) ||
      !['127.0.0.1', 'localhost', '[::1]'].includes(server.hostname) ||
      server.username || server.password) {
    throw new Error('额度服务地址不是本机回环地址');
  }
  const payload = JSON.stringify({ forceRefresh: true });
  const transport = server.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const request = transport.request({
      hostname: server.hostname.replace(/^\[|\]$/g, ''),
      port: server.port,
      path: apiPath,
      method: 'POST',
      rejectUnauthorized: false,
      headers: {
        'Content-Type': 'application/json',
        'Connect-Protocol-Version': '1',
        'x-codeium-csrf-token': authorization,
        'Content-Length': Buffer.byteLength(payload),
      },
      timeout: 8000,
    }, (response) => {
      if (response.statusCode < 200 || response.statusCode >= 300) {
        response.resume();
        reject(new Error('额度服务返回 HTTP ' + response.statusCode));
        return;
      }
      response.setEncoding('utf8');
      let body = '';
      response.on('data', (chunk) => {
        body += chunk;
        if (body.length > 1024 * 1024) response.destroy(new Error('额度响应过大'));
      });
      response.on('error', reject);
      response.on('end', () => {
        try { resolve(JSON.parse(body)); } catch { reject(new Error('额度响应格式无效')); }
      });
    });
    request.on('timeout', () => request.destroy(new Error('等待额度响应超时')));
    request.on('error', reject);
    request.end(payload);
  });
}

function orderBuckets(buckets) {
  if (process.env.QUOTA_BADGE_HOUR_FIRST !== '1') return buckets;
  const weekly = buckets.findIndex((bucket) => bucket.window === 'weekly');
  const hourly = buckets.findIndex((bucket) => bucket.window === '5h');
  if (weekly >= 0 && hourly > weekly) {
    [buckets[weekly], buckets[hourly]] = [buckets[hourly], buckets[weekly]];
  }
  return buckets;
}

function toGroups(result) {
  const source = result?.response?.groups;
  if (!Array.isArray(source)) throw new Error('额度信息缺失');
  return source.map((group) => ({
    label: group?.displayName || '',
    buckets: orderBuckets((Array.isArray(group?.buckets) ? group.buckets : [])
      .filter((bucket) => bucket?.displayName && !bucket.disabled)
      .map((bucket) => {
        const fraction = Number.isFinite(bucket.remainingFraction) ? bucket.remainingFraction : 0;
        const reset = Date.parse(bucket.resetTime);
        return {
          label: bucket.displayName,
          window: bucket.window || '',
          percent: Math.min(100, Math.max(0, fraction * 100)),
          resetAt: Number.isFinite(reset) ? reset : null,
        };
      })),
  })).filter((group) => group.buckets.length);
}

let refreshing = false;
let previousFailure = '';
async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    const groups = toGroups(await getQuotaSummary());
    await mkdir(dirname(snapshotPath), { recursive: true });
    await writeFile(temporaryPath, JSON.stringify({ source: 'quota-badge', updatedAt: Date.now(), groups }), 'utf8');
    await rename(temporaryPath, snapshotPath);
    previousFailure = '';
  } catch (error) {
    const message = error.code || error.message;
    if (message !== previousFailure) console.warn('额度摘要刷新失败：' + message);
    previousFailure = message;
    await rm(temporaryPath, { force: true }).catch(() => {});
  } finally {
    refreshing = false;
  }
}

void refresh();
setInterval(refresh, 60000);

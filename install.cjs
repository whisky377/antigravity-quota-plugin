#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const { digest, parseArchive, patchArchive, readEntry } = require('./src/asar.cjs');

const supportedVersion = '2.35.2';
const sidecarId = 'quota-badge';
const widget = fs.readFileSync(path.join(__dirname, 'src', 'widget.cjs'), 'utf8');
const sidecar = fs.readFileSync(path.join(__dirname, 'src', 'sidecar.mjs'));
const jsonBytes = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');
const versionOf = archive => JSON.parse(readEntry(parseArchive(archive), 'package.json')).version;
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const hasBadge = archive => readEntry(parseArchive(archive), 'dist/main.js').includes('installLocalQuotaBadge');

function atomicWrite(file, data, expected) {
  if (expected === null) {
    assert(!fs.existsSync(file), '文件已存在：' + file);
  } else {
    assert(digest(fs.readFileSync(file)) === expected, '文件已发生变化：' + file);
  }
  const temporary = path.join(path.dirname(file), '.quota-' + randomUUID().slice(0, 12) + '.tmp');
  try {
    fs.writeFileSync(temporary, data, { flag: 'wx' });
    fs.renameSync(temporary, file);
  } finally {
    fs.rmSync(temporary, { force:true });
  }
}

function undoOnError(work) {
  const rollback = [];
  try {
    return work(rollback);
  } catch (error) {
    const errors = [];
    for (const undo of rollback.reverse()) {
      try { undo(); } catch (failure) { errors.push(failure.message); }
    }
    if (errors.length) {
      throw new Error(error.message + '\n自动还原未全部完成：' + errors.join('；'));
    }
    throw error;
  }
}

function getPaths(appOption, geminiOption) {
  const executable = path.resolve(appOption || path.join(process.env.LOCALAPPDATA ||
    path.join(os.homedir(),'AppData','Local'), 'Programs','antigravity','Antigravity.exe'));
  assert(fs.existsSync(executable) && path.basename(executable).toLowerCase() === 'antigravity.exe',
    '找不到 Antigravity.exe，请用 --app 指定它的完整路径。');
  const res = path.join(path.dirname(executable), 'resources');
  const configRoot = path.join(path.resolve(geminiOption || process.env.ANTIGRAVITY_GEMINI_DIR ||
    path.join(os.homedir(), '.gemini')), 'config');
  const pluginDir = path.join(configRoot, 'sidecars', sidecarId);
  return {
    executable, pluginDir, archive: path.join(res, 'app.asar'), config: path.join(configRoot, 'config.json'),
    launcher: path.join(pluginDir, 'sidecar.json'), script: path.join(pluginDir, 'main.mjs'),
    backup: path.join(res, 'app.asar.quota-badge.bak'),
    receipt: path.join(res, 'app.asar.quota-badge.install.json'),
    lock: path.join(res, 'app.asar.quota-badge.lock')
  };
}

function readConfiguration(file) {
  if (!fs.existsSync(file)) throw new Error('找不到 Antigravity 配置。先正常打开客户端一次，再完整退出。');
  const bytes = fs.readFileSync(file);
  const config = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
  assert(config && typeof config === 'object' && !Array.isArray(config), 'Antigravity 配置格式无效。');
  if (config.sidecars !== undefined) {
    assert(config.sidecars && typeof config.sidecars === 'object' && !Array.isArray(config.sidecars), 'sidecars 配置格式无效。');
  }
  return { bytes, config };
}

function install(p) {
  if (fs.existsSync(p.receipt)) throw new Error('检测到本插件的安装记录。先运行 status 查看状态。');
  assert(!fs.existsSync(p.pluginDir) && !fs.existsSync(p.backup), '检测到已有额度插件文件或备份，安装已停止。');
  const original = fs.readFileSync(p.archive);
  const version = versionOf(original);
  assert.equal(version, supportedVersion, '本版本仅支持 Antigravity ' + supportedVersion);
  const enhanced = patchArchive(original, widget);
  const { bytes, config } = readConfiguration(p.config);
  const hadSidecars = Object.hasOwn(config, 'sidecars');
  if (!hadSidecars) config.sidecars = {};
  assert(!Object.hasOwn(config.sidecars, sidecarId), '配置中已经有名为 quota-badge 的插件。');
  config.sidecars[sidecarId] = { enabled:true };
  const updatedConfig = jsonBytes(config);
  const launcher = jsonBytes({
    command: p.executable,
    args:['main.mjs'],
    env:{ ELECTRON_RUN_AS_NODE:'1', QUOTA_BADGE_HOUR_FIRST:'1' },
    restart_policy:'on-failure',
    display_name:'反重力额度插件',
    description:'将当前模型额度显示在客户端左下角。',
    has_web_ui:false
  });
  const receipt = jsonBytes({
    schema:1, version, before:digest(original), installed:digest(enhanced),
    sidecar:digest(sidecar), launcher:digest(launcher), hadSidecars
  });

  undoOnError(rollback => {
    fs.mkdirSync(path.dirname(p.pluginDir), { recursive:true });
    fs.mkdirSync(p.pluginDir);
    rollback.push(() => { if (!fs.readdirSync(p.pluginDir).length) fs.rmdirSync(p.pluginDir); });
    for (const [filename, contents] of [[p.script,sidecar],[p.launcher,launcher],[p.backup,original],[p.receipt,receipt]]) {
      atomicWrite(filename, contents, null);
      rollback.push(() => fs.unlinkSync(filename));
    }
    atomicWrite(p.config, updatedConfig, digest(bytes));
    rollback.push(() => atomicWrite(p.config, bytes, digest(updatedConfig)));
    atomicWrite(p.archive, enhanced, digest(original));
  });
  console.log('已安装。正常启动 Antigravity 后，在「设置」上方点击圆形 Gemini 按钮。');
}

function uninstall(p) {
  assert(fs.existsSync(p.receipt), '没有找到本插件的安装记录。');
  const receipt = readJson(p.receipt);
  assert.equal(receipt.schema, 1, '无法识别安装记录。');
  const original = fs.readFileSync(p.backup);
  assert.equal(digest(original), receipt.before, '原版备份校验失败。');
  const current = fs.readFileSync(p.archive);
  const currentHash = digest(current);
  const restoreArchive = currentHash === receipt.installed;
  const newerArchive = versionOf(current) !== receipt.version && !hasBadge(current);
  assert(restoreArchive || currentHash === receipt.before || newerArchive, '当前程序文件另有改动，无法安全自动还原。');
  const { bytes, config } = readConfiguration(p.config);
  if (config.sidecars && Object.hasOwn(config.sidecars,sidecarId)) {
    delete config.sidecars[sidecarId];
    if (!receipt.hadSidecars && Object.keys(config.sidecars).length === 0) delete config.sidecars;
  }
  const updatedConfig = jsonBytes(config);
  for (const [file, sha] of [[p.script, receipt.sidecar], [p.launcher, receipt.launcher]]) {
    if (fs.existsSync(file)) assert.equal(digest(fs.readFileSync(file)), sha, '插件文件另有改动：' + file);
  }
  undoOnError(rollback => {
    if (restoreArchive) {
      atomicWrite(p.archive, original, currentHash);
      rollback.push(() => atomicWrite(p.archive,current,receipt.before));
    }
    atomicWrite(p.config, updatedConfig, digest(bytes));
    rollback.push(() => atomicWrite(p.config,bytes,digest(updatedConfig)));
    for (const file of [p.script, p.launcher, p.backup, p.receipt]) {
      if (!fs.existsSync(file)) continue;
      const resource = fs.readFileSync(file);
      fs.unlinkSync(file);
      rollback.push(() => atomicWrite(file,resource,null));
    }
  });
  if (fs.existsSync(p.pluginDir) && !fs.readdirSync(p.pluginDir).length) fs.rmdirSync(p.pluginDir);
  console.log(newerArchive ? '已移除旧版插件配置，保留更新后的客户端。' : '已卸载反重力额度插件。');
}

function status(p) {
  const hasRecord = fs.existsSync(p.receipt);
  const archive = fs.readFileSync(p.archive);
  const { config } = readConfiguration(p.config);
  console.log(JSON.stringify({
    appVersion: versionOf(archive), installationRecord: hasRecord,
    quotaBadgePresent:hasBadge(archive),
    sidecarEnabled:config.sidecars?.[sidecarId]?.enabled === true
  },null,2));
}

function main() {
  assert(process.platform === 'win32', '此安装脚本适用于 Windows。');
  const [action, ...flags] = process.argv.slice(2);
  const commands = { install, uninstall, status };
  assert(Object.hasOwn(commands,action), '用法：node install.cjs install|uninstall|status [--app <Antigravity.exe>] [--gemini-dir <目录>]');
  const options = new Map();
  for (let i = 0; i < flags.length; i += 2) {
    assert(['--app','--gemini-dir'].includes(flags[i]) && flags[i+1] && !options.has(flags[i]), '未知或重复参数：' + flags[i]);
    options.set(flags[i],flags[i+1]);
  }
  const paths = getPaths(options.get('--app'),options.get('--gemini-dir'));
  if (action === 'status') return status(paths);
  const lock = fs.openSync(paths.lock, 'wx');
  try {
    commands[action](paths);
  } finally {
    fs.closeSync(lock);
    fs.unlinkSync(paths.lock);
  }
}

try { main(); } catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}



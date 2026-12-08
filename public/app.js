'use strict';
const $ = (selector) => document.querySelector(selector);
let cfg;
let stage = 1;
let attachments = [];
let history = [];
let latest = null;

const descriptions = [
  'Turning your idea into a clear, buildable specification.',
  'Shaping a distinctive, accessible interface and user flow.',
  'Building complete, modular working code.',
  'Finding root causes, edge cases, and regressions.',
  'Reviewing trust boundaries and hardening the software.',
  'Assembling reproducible builds and a verified ZIP.'
];
const el = {
  rail: $('#agentRail'), studio: $('.studio'), robot: $('#robot'), title: $('#agentTitle'),
  subtitle: $('#agentSubtitle'), eyebrow: $('#stageEyebrow'), request: $('#request'),
  revision: $('#revision'), files: $('#files'), attachments: $('#attachments'), run: $('#runButton'),
  revise: $('#reviseButton'), continue: $('#continueButton'), working: $('#working'),
  workingText: $('#workingText'), error: $('#error'), panel: $('#resultPanel'), result: $('#result'),
  resultTitle: $('#resultTitle'), fileList: $('#fileList'), zip: $('#buildZipButton'),
  complete: $('#completePanel'), dot: $('#statusDot'), status: $('#modelStatus')
};

function toast(message) {
  const node = $('#toast');
  node.textContent = message;
  node.classList.add('show');
  window.setTimeout(() => node.classList.remove('show'), 2800);
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
}
function renderRail() {
  el.rail.innerHTML = '<div class="rail-title">WORKFLOW</div>' + cfg.agents.map((agent) => {
    const state = agent.id <= history.length ? 'Complete' : agent.id === stage ? 'In progress' : 'Up next';
    return `<button class="rail-item ${agent.id === stage ? 'active' : ''}" data-stage="${agent.id}" ${agent.id > history.length + 1 ? 'disabled' : ''}><span class="rail-num">${String(agent.id).padStart(2, '0')}</span><span>${escapeHtml(agent.name)}<small class="rail-meta">${state}</small></span></button>`;
  }).join('');
  el.rail.querySelectorAll('[data-stage]').forEach((button) => {
    button.addEventListener('click', () => {
      const target = Number(button.dataset.stage);
      if (target <= history.length + 1) { stage = target; latest = null; renderStage(); }
    });
  });
}
function renderStage() {
  const agent = cfg.agents[stage - 1];
  el.studio.style.setProperty('--agent', agent.color);
  el.studio.style.setProperty('--agent-soft', `${agent.color}18`);
  el.robot.textContent = agent.avatar;
  el.title.textContent = agent.name;
  el.subtitle.textContent = descriptions[stage - 1];
  el.eyebrow.textContent = `AGENT ${stage} OF 6`;
  el.run.innerHTML = `Run ${escapeHtml(agent.name)} <span aria-hidden="true">→</span>`;
  el.run.disabled = false;
  el.panel.hidden = true;
  el.complete.hidden = true;
  el.error.hidden = true;
  $('#runtimeHint').textContent = `${agent.theme} · English interface · multilingual input/output`;
  renderRail();
}
async function loadConfig() {
  try {
    const response = await fetch('/api/config');
    if (!response.ok) throw new Error('Studio server unavailable');
    cfg = await response.json();
    renderStage();
    await checkOllama();
  } catch (error) {
    el.status.textContent = error.message;
    el.dot.classList.remove('online');
  }
}
async function checkOllama() {
  try {
    const response = await fetch('/api/models');
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Ollama unavailable');
    el.dot.classList.add('online');
    el.status.textContent = data.models.length ? `Ollama · ${data.models.length} model${data.models.length === 1 ? '' : 's'}` : 'Ollama connected · pull a model';
  } catch {
    el.status.textContent = 'Ollama unavailable';
    el.dot.classList.remove('online');
  }
}
function readAsData(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}
async function addFiles(fileList) {
  for (const file of [...fileList].slice(0, 12 - attachments.length)) {
    if (file.size > 5_000_000) { toast(`${file.name} exceeds 5 MB and was skipped.`); continue; }
    if (file.type.startsWith('image/')) attachments.push({ name:file.name, type:'image', data:await readAsData(file) });
    else if (/\.(txt|md|json|js|ts|py|html|css|csv|xml|ya?ml)$/i.test(file.name)) attachments.push({ name:file.name, type:'text', text:(await file.text()).slice(0, 20000) });
    else toast(`Unsupported file: ${file.name}`);
  }
  renderAttachments();
}
function renderAttachments() {
  el.attachments.innerHTML = attachments.map((attachment, index) => `<span class="attachment-pill">${escapeHtml(attachment.name)} <button aria-label="Remove ${escapeHtml(attachment.name)}" data-remove="${index}">×</button></span>`).join('');
  el.attachments.querySelectorAll('[data-remove]').forEach((button) => button.addEventListener('click', () => {
    attachments.splice(Number(button.dataset.remove), 1);
    renderAttachments();
  }));
}
async function runAgent(revisionMode = false) {
  const request = el.request.value.trim();
  if (!request) { el.request.focus(); toast('Add a short project request first.'); return; }
  if (revisionMode && !el.revision.value.trim()) { el.revision.focus(); toast('Describe the change you want, or approve and continue.'); return; }
  el.error.hidden = true;
  el.panel.hidden = true;
  el.working.hidden = false;
  el.workingText.textContent = revisionMode ? 'Applying your requested changes…' : `${cfg.agents[stage - 1].name} is working…`;
  el.run.disabled = true;
  el.revise.disabled = true;
  el.continue.disabled = true;
  try {
    const context = history.slice(0, stage - 1).slice(-3).map((item) => ({ label:item.agent, content:item.result }));
    if (revisionMode && latest) context.push({ label:'Current draft to revise', content:latest.result });
    const response = await fetch('/api/run', {
      method:'POST', headers:{ 'Content-Type':'application/json' },
      body:JSON.stringify({ stage, request, revision:revisionMode ? el.revision.value.trim() : '', context, attachments })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Agent request failed.');
    latest = data;
    showResult(data);
    if (data.notes?.length) toast(data.notes.join(' '));
  } catch (error) {
    el.error.textContent = error.message;
    el.error.hidden = false;
  } finally {
    el.working.hidden = true;
    el.run.disabled = false;
    el.revise.disabled = false;
    el.continue.disabled = false;
  }
}
function showResult(data) {
  el.panel.hidden = false;
  el.resultTitle.textContent = `${data.agent} · ${data.model}`;
  el.result.textContent = data.result;
  el.fileList.replaceChildren();
  for (const file of data.files || []) {
    const link = document.createElement('a');
    link.className = 'download-link';
    link.href = URL.createObjectURL(new Blob([file.content], { type:file.mime || 'text/plain' }));
    link.download = file.path.split('/').pop();
    link.textContent = `↓ ${file.path}`;
    el.fileList.appendChild(link);
  }
  el.zip.hidden = stage !== 6;
  $('#speakButton').disabled = !(window.speechSynthesis && window.SpeechSynthesisUtterance);
  el.panel.scrollIntoView({ behavior:'smooth', block:'start' });
}
function approveAndContinue() {
  if (!latest) return;
  if (el.revision.value.trim()) { toast('Use “Revise this stage” to apply your requested changes first.'); return; }
  history = history.filter((item) => item.stage < stage);
  history.push({ ...latest, stage });
  if (stage < 6) {
    stage += 1;
    latest = null;
    el.revision.value = '';
    renderStage();
    window.scrollTo({ top:0, behavior:'smooth' });
    return;
  }
  renderRail();
  $('#gateHint').textContent = 'All six stages approved.';
  el.continue.textContent = 'Workflow complete';
  el.continue.disabled = true;
  el.complete.hidden = false;
  el.complete.scrollIntoView({ behavior:'smooth', block:'nearest' });
  toast('All six stages are complete.');
}
async function buildZip() {
  const all = history.flatMap((item) => item.files || []);
  if (latest?.stage === 6) all.push(...(latest.files || []));
  const unique = new Map(all.map((file) => [file.path, file]));
  if (!unique.size) { toast('No generated files to package yet.'); return; }
  try {
    const response = await fetch('/api/package', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ files:[...unique.values()] }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not build ZIP.');
    const binary = Uint8Array.from(atob(data.data), (char) => char.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([binary], { type:'application/zip' }));
    const link = document.createElement('a'); link.href = url; link.download = data.filename; link.click();
    URL.revokeObjectURL(url);
    toast(`ZIP created with ${data.count} files.`);
  } catch (error) { toast(error.message); }
}
el.run.addEventListener('click', () => runAgent(false));
el.revise.addEventListener('click', () => runAgent(true));
el.continue.addEventListener('click', approveAndContinue);
el.files.addEventListener('change', async (event) => { try { await addFiles(event.target.files); } catch (error) { toast(error.message); } event.target.value = ''; });
el.zip.addEventListener('click', buildZip);
$('#finalZipButton').addEventListener('click', buildZip);
$('#speakButton').addEventListener('click', () => {
  if (!latest || !window.speechSynthesis) return;
  const utterance = new SpeechSynthesisUtterance(latest.result);
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
});
$('#voiceButton').addEventListener('click', () => {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) { toast('Voice input is not supported in this browser.'); return; }
  const recognition = new Recognition();
  recognition.interimResults = false;
  recognition.onresult = (event) => { el.request.value += `${el.request.value ? ' ' : ''}${event.results[0][0].transcript}`; };
  recognition.onerror = (event) => toast(event.error === 'not-allowed' ? 'Microphone permission was denied.' : 'Voice input unavailable.');
  recognition.start();
});
document.addEventListener('paste', async (event) => {
  const items = [...(event.clipboardData?.items || [])];
  const images = items.filter((item) => item.type.startsWith('image/')).map((item) => item.getAsFile()).filter(Boolean);
  if (images.length) { event.preventDefault(); await addFiles(images); }
});
el.request.addEventListener('keydown', (event) => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') runAgent(false); });
loadConfig();

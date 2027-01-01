/* Conexión con la IA que redacta los informes. La clave solo vive en este equipo. */
export const PROVEEDORES = {
  groq: { n: 'Groq', base: 'https://api.groq.com/openai/v1', modelos: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'], clave: 'https://console.groq.com/keys', nota: 'Groq no conserva lo que envías, salvo para resolver fallas o investigar abusos.' },
  gemini: { n: 'Gemini', base: 'https://generativelanguage.googleapis.com/v1beta/openai', modelos: ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.6-flash'], clave: 'https://aistudio.google.com/apikey', nota: 'En el plan gratuito, Google puede usar lo que envías para mejorar sus productos.' },
  mistral: { n: 'Mistral', base: 'https://api.mistral.ai/v1', modelos: ['mistral-large-latest', 'mistral-medium-latest', 'mistral-small-latest'], clave: 'https://console.mistral.ai/api-keys', nota: 'En el plan gratuito, Mistral puede usar lo que envías para entrenar sus modelos.' }
};
export const modeloDe = (ia) => ia.modelo[ia.prov] || PROVEEDORES[ia.prov].modelos[0];

async function llamar(ia, ruta, cuerpo, signal) {
  const p = PROVEEDORES[ia.prov], corte = new AbortController(), reloj = setTimeout(() => corte.abort(), 90000);
  signal?.addEventListener('abort', () => corte.abort());
  let r, j;
  try {
    r = await fetch(p.base + ruta, { method: cuerpo ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + ia.claves[ia.prov], ...(cuerpo && { 'content-type': 'application/json' }) }, body: cuerpo && JSON.stringify(cuerpo), signal: corte.signal });
    j = await r.json().catch(() => null);
  } catch (e) {
    if (signal?.aborted) throw new DOMException('cancelado', 'AbortError');
    throw new Error(corte.signal.aborted ? `${p.n} tardó demasiado. Inténtalo otra vez.` : `No se pudo conectar con ${p.n}. Revisa tu señal o arma el informe sin IA.`);
  } finally { clearTimeout(reloj); }
  if (r.ok) return j;
  const m = String((Array.isArray(j) ? j[0] : j)?.error?.message || j?.detail || j?.message || ''); // Gemini envuelve el error en una lista
  if (r.status === 401 || r.status === 403 || /api.?key/i.test(m)) throw new Error(`${p.n} rechazó la clave. Revisa que esté completa y vigente.`);
  if (r.status === 429) throw new Error(`${p.n} llegó a su límite por ahora. Espera un minuto o cambia de proveedor.`);
  if (r.status === 404 || /model.*(not exist|not found|decommission)/i.test(m)) throw new Error(`El modelo ${cuerpo?.model || ''} no está disponible en ${p.n}. Elige otro.`);
  throw new Error(`${p.n} respondió ${r.status}. ${m.slice(0, 140)}`);
}

/** Comprueba la clave sin gastar cuota de redacción. Devuelve false si el modelo elegido no figura en la lista. */
export async function probar(ia) {
  const ids = ((await llamar(ia, '/models'))?.data || []).map((m) => String(m.id).replace(/^models\//, ''));
  return !ids.length || ids.includes(modeloDe(ia));
}

export async function redactar(ia, sistema, usuario, signal) {
  const cuerpo = { model: modeloDe(ia), messages: [{ role: 'system', content: sistema }, { role: 'user', content: usuario }] };
  if (ia.prov === 'groq') { cuerpo.max_completion_tokens = 4000; if (/gpt-oss/.test(cuerpo.model)) cuerpo.reasoning_effort = 'medium'; } else cuerpo.max_tokens = 6000;
  const j = await llamar(ia, '/chat/completions', cuerpo, signal);
  return j?.choices?.[0]?.message?.content || '';
}

// Sesión del equipo (fase 2; rehecha el 20/11/2026 con las observaciones de Luis). Va en TODAS las páginas del equipo:
//   <script src="sesion.js" data-pagina="inicio"></script>   (en consentimiento/ y nota/: src="../sesion.js")
// · Se entra con Usuario (luis, yiyi, kat, ipad…) + PIN de 6 números y "Entrar". Sin botones de personas ni teclado.
// · La clave maestra del estudio solo se pide al crear un PIN o en un aparato nuevo; al escribirla, el aparato queda registrado.
// · Cada perfil ve los módulos de su tipo de acceso: data-ver="nota panel" sale si tiene alguno; "dueno" = solo dueños.
// · Sin usarse: el iPad se cierra a las 8 horas (Luis, 12/12; antes 6); los demás perfiles, a las 48 horas (Luis, 25/11). Lo que estaba a medias no se pierde.
// · Al entrar otra persona, siempre llega al Inicio. "Cambiar de persona" solo está en el Inicio, y pregunta antes.
// · Toda petición al Apps Script lleva la sesión; el servidor revisa que valga y que el perfil tenga acceso.
// · Casita: los elementos con class="yp-casita" quedan fijos arriba (los estilos van aquí para que sean iguales en todas).
(function () {
  'use strict';
  var AS_URL = 'https://script.google.com/macros/s/AKfycbwJhAO5anQhZ_tzZ7f6jSE133AxFzSLU2rXkVH1vdtH9SlkMlbnvdjbez3786HIEhAf/exec';
  var yo = document.currentScript, PAG = (yo && yo.getAttribute('data-pagina')) || 'inicio';
  var INICIO = PAG === 'consentimiento' || PAG === 'nota' ? '../' : './';
  // Qué módulo pide cada página ('*' = todos; 'dueno' = solo dueños)
  var PAGINAS = { inicio: '*', ayuda: '*', consentimiento: 'consentimiento', fichas: 'fichas', nota: 'nota', panel: 'panel', clientas: 'clientas', config: 'config', perfiles: 'dueno', avisos: 'avisos', ligar: 'dueno', precios: 'precios catalogo pedidos', catalogo: 'catalogo', pedidos: 'pedidos', bazar: 'pedidos precios catalogo', citas: 'citas agendar', tareas: 'tareas', finanzas: 'finanzas' };
  var HORA = 60 * 60 * 1000, LIMITE = { ipad: 8 * HORA, otro: 48 * HORA };
  var K = { clave: 'yp_pink_clave', sesion: 'yp_sesion', act: 'yp_actividad' };
  // Sin la clave del aparato, las páginas usan esta marca: el servidor deja pasar con la sesión con PIN (Pink.gs pinkCheckClave)
  var CON_SESION = 'con-sesion-pin';
  // Fuera de yiyipash.com (una copia en la computadora) no hay servidor: se comporta como dueño, sin pedir nada
  var SIN_SERVIDOR = !/(\.github\.io|(^|\.)yiyipash\.com|^localhost|^127\.0\.0\.1)$/.test(location.hostname);

  // (12/12) ¿El navegador deja guardar? Si no (memoria bloqueada), se avisa al entrar. La navegación privada de Safari sí deja
  // guardar mientras la pestaña siga abierta y no se puede detectar sin falsos avisos: por eso solo se avisa si falla de verdad.
  var SIN_MEMORIA = (function () { try { var k = 'yp_prueba_memoria'; localStorage.setItem(k, '1'); var ok = localStorage.getItem(k) === '1'; localStorage.removeItem(k); return !ok; } catch (e) { return true; } })();
  var ls = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} },
  };
  // Tema: Claro u Oscuro (Luis, 02/12; antes Normal / Rosa suave / Ciruela del 30/11). Un solo botón con sol y luna en el Inicio;
  // queda guardado en el aparato (yp_tema). Los valores viejos siguen valiendo: normal = Claro, ciruela u oscuro = Oscuro,
  // y "suave" (Rosa suave, que se quitó) pasa a Claro. Se aplica antes de pintar para que no parpadee.
  // La nota y el consentimiento siempre van en Claro (los ve la clienta y llevan la firma).
  var tema = function () { var t = ls.get('yp_tema'); return t === 'ciruela' || t === 'oscuro' ? 'ciruela' : 'normal'; };
  var SIN_TEMA = PAG === 'nota' || PAG === 'consentimiento';
  function ponerTema(t) {
    var h = document.documentElement;
    h.classList.remove('yp-suave', 'yp-ciruela', 'yp-oscuro');
    h.setAttribute('data-yp-pag', PAG);
    if (!SIN_TEMA && t !== 'normal') h.classList.add('yp-' + t);
  }
  ponerTema(tema());
  try { localStorage.removeItem('yp_perfiles'); localStorage.removeItem('yp_aparato'); } catch (e) {}   // de la primera versión
  function leerSesion() {
    try {
      var s = JSON.parse(ls.get(K.sesion) || 'null');
      if (!s || !s.token || !s.modulos) return null;          // sin "modulos" = sesión de la primera versión: se vuelve a entrar
      var exp = Number(String(s.token).split('.')[1]) || 0;
      return exp > Date.now() ? s : null;
    } catch (e) { return null; }
  }
  try { if (leerSesion() && !ls.get(K.clave)) ls.set(K.clave, CON_SESION); } catch (e) {}
  var limiteDe = function (s) { return s && s.clave_rol === 'ipad' ? LIMITE.ipad : LIMITE.otro; };
  // Módulos por persona (12/12, Luis): ni un Dueño los ve solo por serlo; los tiene que tener en su perfil (lo revisa también el servidor)
  var PERSONALES = ['finanzas'];
  function puede(s, lista) {
    if (!s) return false;
    var l = String(lista || '').split(/\s+/).filter(Boolean);
    if (l.some(function (m) { return PERSONALES.indexOf(m) >= 0 && (s.modulos || []).indexOf(m) >= 0; })) return true;
    l = l.filter(function (m) { return PERSONALES.indexOf(m) < 0; });
    if (!l.length) return false;
    if (s.clave_rol === 'dueno') return true;
    return l.some(function (m) { return m === '*' || (m !== 'dueno' && s.modulos.indexOf(m) >= 0); });
  }

  // ── Toda petición al Apps Script lleva la sesión ─────────────────────
  // (12/12) Si el servidor contesta que no hay sesión válida ("Tu sesión ya no vale…" o "Clave de equipo incorrecta",
  // p. ej. el iPad pasó 8 h sin usarse o Safari en navegación privada borró la memoria), la página NO ve ese error:
  // sale la pantalla de Entrar encima (lo capturado sigue detrás), y al entrar la misma petición se manda otra vez con la
  // sesión nueva. Es seguro repetirla: el servidor la rechazó antes de hacer nada. "Sin acceso" no entra aquí.
  var fetch0 = window.fetch.bind(window);
  var SIN_SESION = /sesión ya no vale|Clave de equipo incorrecta/i;
  var AVISO_CERRADA = 'Tu sesión se cerró. Vuelve a entrar con tu PIN.';
  var esperaEntrar = null, soltarEntrar = null;
  function pedirEntrar() {
    if (!esperaEntrar) {
      esperaEntrar = new Promise(function (res) { soltarEntrar = res; });
      cerrar(AVISO_CERRADA);
    }
    return esperaEntrar;
  }
  function conSesion(init, forzar) {
    if (!init || typeof init.body !== 'string' || init.body.charAt(0) !== '{') return init;
    var s = leerSesion();
    if (!s) return init;
    try { var b = JSON.parse(init.body); if (!b.sesion || forzar) { b.sesion = s.token; return Object.assign({}, init, { body: JSON.stringify(b) }); } } catch (e) {}
    return init;
  }
  window.fetch = function (url, init) {
    var u = String(url && url.url || url || ''), api = /\/exec(\?|$)/.test(u);
    if (!api) return fetch0(url, init);
    var accion = ''; try { accion = String(JSON.parse(init.body).action || ''); } catch (e) {}
    var intento = function (n) {
      return fetch0(url, conSesion(init, n > 0)).then(function (r) {
        if (n > 1 || /^consent_perf_(entrar|crear_pin)$/.test(accion)) return r;
        return r.clone().json().then(function (j) {
          if (!(j && !j.ok && SIN_SESION.test(j.error || ''))) return r;
          return pedirEntrar().then(function () { return intento(n + 1); });
        }, function () { return r; });
      });
    };
    return intento(0);
  };
  function api(action, data) {
    var body = Object.assign({ action: action, clave: ls.get(K.clave) || '' }, data || {});
    return fetch0(AS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body), redirect: 'follow' })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) throw new Error(j.error || 'Error del servidor'); return j.data; });
  }

  // ── Estilos (todo con prefijo ys- / yp-) ─────────────────────────────
  var css = document.createElement('style');
  css.textContent = [
    '.ys-capa{position:fixed;inset:0;z-index:2147483000;background:#ffe1ee;color:#3b1f2e;font-family:Montserrat,system-ui,-apple-system,"Segoe UI",sans-serif;font-size:15px;line-height:1.45;overflow:auto;',
    'padding:calc(18px + env(safe-area-inset-top,0px)) max(16px,env(safe-area-inset-right,0px)) 32px max(16px,env(safe-area-inset-left,0px))}',
    '.ys-in{max-width:420px;margin:0 auto;display:grid;gap:12px}',
    '.ys-capa h1{margin:4px 0 0;font-size:23px;font-weight:700;color:#b82a6c}',
    '.ys-hint{margin:0;color:#7d5468;font-size:13.5px}',
    '.ys-aviso{margin:0;background:#fff;border:1.5px solid #f8c4dc;border-radius:12px;padding:9px 12px;font-size:13.5px;font-weight:600;color:#7d5468}',
    '.ys-card{background:#fff;border:1.5px solid #f8c4dc;border-radius:16px;padding:14px;display:grid;gap:12px}',
    '.ys-capa label{display:grid;gap:5px;font-size:13px;font-weight:600}',
    '.ys-capa label small{font-weight:400;color:#7d5468}',
    '.ys-capa input{font:inherit;font-size:16px;padding:11px 12px;border:1.5px solid #f8c4dc;border-radius:10px;background:#fff7fb;color:#3b1f2e;width:100%;box-sizing:border-box}',
    '.ys-capa input.ys-pin:not(:placeholder-shown){letter-spacing:6px;font-variant-numeric:tabular-nums}',
    '.ys-btn{border:none;border-radius:999px;background:linear-gradient(135deg,#d6347f,#ff74af);color:#fff;font:inherit;font-weight:700;font-size:15px;padding:12px 14px;cursor:pointer;text-align:center;text-decoration:none}',
    '.ys-btn.sec{background:#fff;color:#d6347f;border:1.5px solid #f8c4dc}',
    '.ys-btn:disabled{opacity:.6}',
    '.ys-err{color:#b4232b;font-size:13.5px;margin:0;min-height:1.2em}',
    '.ys-capa button:focus-visible,.ys-capa a:focus-visible,.ys-capa input:focus-visible{outline:3px solid #ff74af;outline-offset:2px}',
    '.ys-quien{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-family:Montserrat,system-ui,sans-serif;font-size:13px;color:#7d5468}',
    '.ys-chip{display:inline-flex;align-items:center;gap:6px;background:#fff;border:1.5px solid #f8c4dc;border-radius:999px;padding:4px 10px;font-weight:600;color:#3b1f2e}',
    '.ys-chip::before{content:"";width:8px;height:8px;border-radius:50%;background:#d6347f}',
    '.ys-link{background:none;border:none;font:inherit;font-size:13px;font-weight:700;color:#d6347f;cursor:pointer;padding:6px 4px}',
    '.yp-casita{position:sticky;top:calc(env(safe-area-inset-top,0px) + 8px);z-index:60;display:inline-flex;align-items:center;gap:5px;width:max-content;align-self:flex-start;',
    'font:600 13px Montserrat,system-ui,sans-serif;color:#d6347f;background:#fff;border:1.5px solid #f8c4dc;border-radius:999px;padding:6px 13px;text-decoration:none;box-shadow:0 2px 0 #f8c4dc;margin:4px 0}',
    '.yp-casita:focus-visible{outline:3px solid #ff74af;outline-offset:2px}',
    '[data-ver].ys-oculto{display:none!important}',
    // ── Temas: cambian los colores base de cada página (--bg, --surface, --fg…) ──
    '.ys-tema{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;padding:0;border:1.5px solid #f8c4dc;border-radius:999px;background:#fff;color:#b82a6c;cursor:pointer}',
    '.ys-tema svg{width:18px;height:18px;display:block}',
    '.ys-tema:focus-visible{outline:3px solid #ff74af;outline-offset:2px}',
    // Ciruela: oscuro hecho a mano
    ':root.yp-ciruela{color-scheme:dark;--bg:#1d1218;--surface:#2a1b23;--fg:#f6e7ee;--mu:#c4a7b5;--line:#4a2d3c;--soft:#3a2430;--accent:#e0478c;--accent2:#ff74af;--on-accent:#ffffff;',
    '--ok:#5fd39a;--ok-bg:#173a2a;--ok2:#173a2a;--bad:#ff7b82;--bad-bg:#3e1a1e;--bad2:#3e1a1e;--warn:#f3c15c;--warn2:#3d2e12;--warn-bg:#3d2e12;--warn-fg:#f3c15c;',
    '--gris:#3a2b33;--gris-fg:#c9b6bf;--c3:#24171e;--sb:#24171e;--wa2:#173a2a;--team-soft:#33283b}',
    ':root.yp-ciruela body{background:var(--bg);color:var(--fg)}',
    ':root.yp-ciruela{--k-11573a:#a0bcb0;--k-1d4f80:#a5b9cc;--k-1d6b5c:#a5c4be;--k-1f6b47:#a5c4b5;--k-555:#bbbbbb;--k-5b3a9a:#bdb0d7;--k-5d6b62:#bec4c0;--k-6a3ba8:#c3b1dc;--k-6b4000:#c4b399;--k-7a4b00:#cab799;--k-7a5a0c:#cabd9e;--k-8a3712:#d0afa0;--k-8a5200:#d0ba99;--k-8a5a00:#d0bd99;--k-8a6414:#d0c1a1;--k-8f1d22:#d2a5a7;--k-a3245f:#daa7bf;--k-b82a6c:#e3aac4;--k-d8f2e6:#3b3639;--k-e0f4ef:#3c363a;--k-e8efe9:#3d3539;--k-ece3fb:#3e333c;--k-eee:#3e353a;--k-eee4e8:#3e3439;--k-efe4fb:#3f343c;--k-f3eaee:#3f353a;--k-f8eecd:#403535;--k-fde2e2:#413338;--k-fde4ef:#41343a;--k-ffe1ee:#41333a;--k-fff0d6:#413636;--k-fff4dd:#413638;--k-fff7e6:#413739;--k-fff7fb:#41373c;--k-fffaf0:#41373b}',
    ':root.yp-ciruela h1{color:#ff8cc0}',
    ':root.yp-ciruela .logo{background:#ffe1ee;border-radius:14px;padding:5px 10px}',
    ':root.yp-ciruela[data-yp-pag=tareas]{--c:#b89af0;--c2:#3b2c58;--c3:#211a2c}',
    ':root.yp-ciruela[data-yp-pag=citas]{--c:#7fb6ee;--c2:#233a52;--c3:#18222e}',
    ':root.yp-ciruela[data-yp-pag=pedidos],:root.yp-ciruela[data-yp-pag=catalogo],:root.yp-ciruela[data-yp-pag=precios],:root.yp-ciruela[data-yp-pag=bazar]{--c:#ff9a66;--c2:#4a2a1c;--c3:#2a1a14}',
    ':root.yp-ciruela[data-yp-pag=config]{--conf:#a9b8d4;--conf2:#3a3f52}',
    '.yp-ciruela .m-cons{--c:#ff8cc0;--c2:#4f2a3d}.yp-ciruela .m-vent{--c:#ff9a66;--c2:#4a2a1c}.yp-ciruela .m-cli{--c:#c99cf5;--c2:#3c2a52}.yp-ciruela .m-ayu{--c:#5fd3bd;--c2:#173a34}',
    '.yp-ciruela .m-conf{--c:#a9b8d4;--c2:#3a3f52}.yp-ciruela .m-av{--c:#5fd39a;--c2:#173a2a}.yp-ciruela .m-cit{--c:#7fb6ee;--c2:#233a52}.yp-ciruela .m-tar{--c:#b89af0;--c2:#3b2c58}',
    '.yp-ciruela .op.hay b,.yp-ciruela .op.hay small{color:#1d1218}',
    '.yp-ciruela .ys-chip,.yp-ciruela .yp-casita,.yp-ciruela .yp-fotos-bt button,.yp-ciruela .ys-aviso,.yp-ciruela .ys-card,.yp-ciruela .ys-tema{background:#2a1b23;color:#f6e7ee;border-color:#4a2d3c;box-shadow:none}',
    '.yp-ciruela .yp-casita,.yp-ciruela .yp-fotos-bt button{color:#ff8cc0}',
    '.yp-ciruela .ys-tema{color:#ffd27a}',
    '.yp-ciruela .ys-capa{background:#1d1218;color:#f6e7ee}.yp-ciruela .ys-capa h1{color:#ff8cc0}.yp-ciruela .ys-hint,.yp-ciruela .ys-capa label small{color:#c4a7b5}',
    '.yp-ciruela .ys-capa input{background:#24171e;color:#f6e7ee;border-color:#4a2d3c}',
    '.yp-ciruela .yp-foto{background:#24171e;border-color:#4a2d3c}',
    '.yp-wa{display:block;text-align:center;text-decoration:none;border-radius:999px;padding:11px 14px;font:700 14px Montserrat,system-ui,sans-serif;background:#1f8a5b;color:#fff;border:none}',
    '.yp-wa[aria-disabled="true"]{background:#e8efe9;color:#5d6b62;pointer-events:none}.yp-wa:focus-visible{outline:3px solid #ff74af;outline-offset:2px}',
    '.yp-fotos{display:grid;gap:8px}.yp-fotos-bt{display:flex;gap:8px;flex-wrap:wrap}',
    '.yp-fotos-bt button{flex:1 1 140px;font:600 14px Montserrat,system-ui,sans-serif;color:#d6347f;background:#fff;border:1.5px solid #f8c4dc;border-radius:12px;padding:11px 10px;cursor:pointer}',
    '.yp-fotos-bt button:focus-visible{outline:3px solid #ff74af;outline-offset:2px}',
    '.yp-fotos-l{display:flex;gap:8px;flex-wrap:wrap}.yp-fotos-l:empty{display:none}',
    '.yp-foto{position:relative;width:64px;height:64px;border-radius:10px;overflow:hidden;border:1.5px solid #f8c4dc;background:#fff7fb}',
    '.yp-foto img{width:100%;height:100%;object-fit:cover;display:block}',
    '.yp-foto button{position:absolute;top:2px;right:2px;width:24px;height:24px;border-radius:50%;border:none;background:rgba(59,31,46,.75);color:#fff;font-size:14px;line-height:24px;padding:0;cursor:pointer}',
  ].join('');
  document.head.appendChild(css);

  var capa = null;
  function abrirCapa(html) {
    if (!capa) { capa = document.createElement('div'); capa.className = 'ys-capa'; capa.setAttribute('role', 'dialog'); capa.setAttribute('aria-modal', 'true'); }
    capa.innerHTML = '<div class="ys-in">' + html + '</div>';
    (document.body || document.documentElement).appendChild(capa);
    try { document.documentElement.style.overflow = 'hidden'; } catch (e) {}
    return capa;
  }
  var capaAbierta = function () { return !!(capa && capa.parentNode); };
  function cerrarCapa() { if (capa && capa.parentNode) capa.parentNode.removeChild(capa); try { document.documentElement.style.overflow = ''; } catch (e) {} }
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var q = function (sel) { return capa.querySelector(sel); };
  var soloNumeros = function (el) { el.addEventListener('input', function () { var v = el.value.replace(/\D/g, '').slice(0, 6); if (v !== el.value) el.value = v; }); };
  var pinFacil = function (p) { return /^(\d)\1{5}$/.test(p) || '0123456789'.indexOf(p) >= 0 || '9876543210'.indexOf(p) >= 0; };
  var errClave = function (m) { return /Clave de equipo|clave maestra/i.test(m); };

  // ── Entrar: usuario + PIN ────────────────────────────────────────────
  var paso = { usuario: '', pin: '', clave: '', aviso: '' };
  function pantallaEntrar(aviso, err) {
    paso.aviso = aviso || '';
    var nuevo = false;   // (Luis, 20/11) entrar ya no pide la clave del aparato: basta usuario + PIN. La clave maestra solo se pide al crear un PIN.
    abrirCapa((paso.aviso ? '<p class="ys-aviso">' + esc(paso.aviso) + '</p>' : '') +
      (SIN_MEMORIA ? '<p class="ys-aviso">Este navegador no está guardando nada (¿navegación privada?). El aparato no recordará tu sesión: usa Safari o Chrome normal.</p>' : '') +
      '<h1>Entrar</h1><form class="ys-card" id="ysF" autocomplete="off">' +
      '<label>Usuario<input type="text" id="ysU" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="Ej. luis" value="' + esc(paso.usuario) + '"></label>' +
      '<label>PIN<input type="password" id="ysP" class="ys-pin" inputmode="numeric" placeholder="6 números"></label>' +
      (nuevo ? '<label>Clave maestra del estudio <small>Este aparato es nuevo: la escribe Luis o Yoltic una sola vez.</small><input type="password" id="ysC" value="' + esc(paso.clave) + '"></label>' : '') +
      '<button class="ys-btn" id="ysB">Entrar</button><p class="ys-err" id="ysE" role="alert">' + esc(err || '') + '</p></form>');
    soloNumeros(q('#ysP'));
    (paso.usuario ? q('#ysP') : q('#ysU')).focus();
    q('#ysF').onsubmit = function (e) {
      e.preventDefault();
      var u = q('#ysU').value.trim(), p = q('#ysP').value, c = q('#ysC') ? q('#ysC').value : '';
      if (!u) { q('#ysE').textContent = 'Escribe tu usuario.'; return q('#ysU').focus(); }
      if (!/^\d{6}$/.test(p)) { q('#ysE').textContent = 'El PIN son 6 números.'; return q('#ysP').focus(); }
      if (q('#ysC') && !c) { q('#ysE').textContent = 'Falta la clave maestra del estudio.'; return q('#ysC').focus(); }
      paso.usuario = u; paso.pin = p; paso.clave = c;
      q('#ysB').disabled = true; q('#ysB').textContent = 'Revisando…'; q('#ysE').textContent = '';
      api('consent_perf_entrar', { usuario: u, pin: p, clave: c || ls.get(K.clave) || '' }).then(function (r) {
        if (r.crear) return primeraVez(r.usuario);
        entro(r);
      }).catch(function (x) {
        if (errClave(x.message)) { if (!c) ls.del(K.clave); return pantallaEntrar(paso.aviso, c ? 'La clave maestra no es correcta.' : 'La clave de este aparato cambió. Escribe la clave maestra.'); }
        q('#ysB').disabled = false; q('#ysB').textContent = 'Entrar';
        q('#ysE').textContent = /Failed to fetch|NetworkError|Load failed/i.test(x.message) ? 'No hay conexión. Revisa el internet e intenta otra vez.' : x.message;
        if (/PIN/.test(x.message)) { q('#ysP').value = ''; q('#ysP').focus(); }
      });
    };
  }
  // Primera vez (o PIN reiniciado): el PIN que escribió es el nuevo; se confirma y Luis o Yoltic ponen la clave maestra
  function primeraVez(usuario) {
    if (pinFacil(paso.pin)) { paso.pin = ''; return pantallaEntrar(paso.aviso, 'Hola, ' + usuario + '. Es tu primera vez: ese PIN es muy fácil de adivinar. Elige otro.'); }
    var yaClave = !!paso.clave;          // (ya no se escribe al entrar: aquí siempre se pide)
    abrirCapa('<h1>Hola, ' + esc(usuario) + '</h1><p class="ys-hint">Es tu primera vez (o te reiniciaron el PIN). El PIN que escribiste será el tuyo.</p>' +
      '<form class="ys-card" id="ysF" autocomplete="off">' +
      '<label>Escribe tu PIN otra vez<input type="password" id="ysP2" class="ys-pin" inputmode="numeric" placeholder="6 números"></label>' +
      (yaClave ? '' : '<label>Clave maestra del estudio <small>La escribe Luis o Yoltic.</small><input type="password" id="ysC"></label>') +
      '<button class="ys-btn" id="ysB">Crear mi PIN y entrar</button><button class="ys-btn sec" type="button" id="ysV">Volver</button>' +
      '<p class="ys-err" id="ysE" role="alert"></p></form>');
    soloNumeros(q('#ysP2')); q('#ysP2').focus();
    q('#ysV').onclick = function () { paso.pin = ''; pantallaEntrar(paso.aviso); };
    q('#ysF').onsubmit = function (e) {
      e.preventDefault();
      var p2 = q('#ysP2').value, c = yaClave ? paso.clave : q('#ysC').value;
      if (p2 !== paso.pin) { paso.pin = ''; return pantallaEntrar(paso.aviso, 'Los dos PIN no son iguales. Empieza otra vez.'); }
      if (!c) { q('#ysE').textContent = 'Falta la clave maestra del estudio.'; return q('#ysC').focus(); }
      q('#ysB').disabled = true; q('#ysB').textContent = 'Creando…'; q('#ysE').textContent = '';
      api('consent_perf_crear_pin', { usuario: usuario, pin: paso.pin, clave_general: c, clave: c }).then(function (s) { paso.clave = c; entro(s); })
        .catch(function (x) { q('#ysB').disabled = false; q('#ysB').textContent = 'Crear mi PIN y entrar'; q('#ysE').textContent = errClave(x.message) ? 'La clave maestra no es correcta.' : x.message; });
    };
  }
  function entro(s) {
    if (paso.clave) ls.set(K.clave, paso.clave);           // el aparato queda registrado
    else if (!ls.get(K.clave)) ls.set(K.clave, CON_SESION);
    ls.set(K.sesion, JSON.stringify(s));
    ls.set(K.act, String(Date.now()));
    if (s.colab && s.clave_rol !== 'ipad') { ls.set('yp_elaboro_id', s.colab.id); ls.set('yp_elaboro_alias', s.colab.alias); }
    else { ls.del('yp_elaboro_id'); ls.del('yp_elaboro_alias'); }
    paso = { usuario: '', pin: '', clave: '', aviso: '' };
    // La misma persona (se le cerró por tiempo): sigue donde estaba. Si la sesión se cerró sola (tiempo o el servidor ya no la
    // aceptó), quien entre también sigue en la página con lo capturado, si tiene acceso (Luis, 12/12). Otra persona por
    // "Cambiar de persona": siempre al Inicio.
    if (seguirAqui || (sesionAlAbrir && sesionAlAbrir.id === s.id)) {
      seguirAqui = false; sesionAlAbrir = s; cerrarCapa(); aplicar(s);
      if (soltarEntrar) { var f = soltarEntrar; esperaEntrar = soltarEntrar = null; f(s); }   // repite lo que el servidor rechazó
      return;
    }
    if (PAG === 'inicio') return location.reload();
    location.replace(INICIO);
  }

  // ── Permisos y "quién está" ──────────────────────────────────────────
  function aplicar(s) {
    window.YP_SESION = s;
    document.querySelectorAll('[data-ver]').forEach(function (el) { el.classList.toggle('ys-oculto', !puede(s, el.getAttribute('data-ver'))); });
    if (!puede(s, PAGINAS[PAG] || 'dueno')) {
      abrirCapa('<h1>Tu perfil no tiene acceso a esta parte</h1><p class="ys-hint">Entraste como ' + esc(s.usuario || s.nombre) + '. Si lo necesitas, pídele a Luis o Yoltic que te lo den.</p>' +
        '<a class="ys-btn" href="' + INICIO + '">Ir al Inicio</a>');
      return;
    }
    if (PAG === 'inicio') pintarQuien(s);
    try { document.dispatchEvent(new CustomEvent('yp-sesion', { detail: s })); } catch (e) {}
  }
  var ROL_TXT = { 'Dueño': 'Dueño', 'iPad': 'iPad del estudio' };
  var LUNA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a6.8 6.8 0 0 0 10.7 10.7z"/></svg>';
  var SOL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg>';
  function pintarQuien(s) {
    var sal = document.getElementById('saludo');
    if (sal) sal.textContent = 'Hola, ' + (s.usuario || s.nombre);
    var box = document.getElementById('ysQuien');
    if (!box) { box = document.createElement('div'); box.id = 'ysQuien'; box.className = 'ys-quien'; if (sal && sal.parentNode) sal.parentNode.insertBefore(box, sal.nextSibling); else document.body.insertBefore(box, document.body.firstChild); }
    box.innerHTML = '<span class="ys-chip">' + esc(s.usuario || s.nombre) + ' · ' + esc(ROL_TXT[s.rol] || s.rol) + '</span>' +
      '<button class="ys-tema" type="button" id="ysTema"></button><button class="ys-link" type="button" id="ysCambiar">Cambiar de persona</button>';
    var bt = document.getElementById('ysTema');
    // En Claro se ve la luna (toca para Oscuro); en Oscuro se ve el sol (toca para Claro)
    var pintarTema = function () {
      var osc = tema() === 'ciruela';
      bt.innerHTML = osc ? SOL : LUNA;
      bt.setAttribute('aria-label', osc ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
      bt.title = osc ? 'Tema claro' : 'Tema oscuro';
    };
    pintarTema();
    bt.onclick = function () { ls.set('yp_tema', tema() === 'ciruela' ? 'normal' : 'ciruela'); ponerTema(tema()); pintarTema(); };
    document.getElementById('ysCambiar').onclick = function () {
      if (confirm('¿Seguro que quieres cerrar tu sesión y cambiar de persona?')) cerrar('');
    };
  }
  var seguirAqui = false;
  function cerrar(aviso) {
    seguirAqui = !!aviso;             // se cerró sola (con aviso) → al entrar sigue aquí; "Cambiar de persona" (sin aviso) → al Inicio
    ls.del(K.sesion);
    window.YP_SESION = null;
    pantallaEntrar(aviso);
  }

  // ── Tiempo sin usarse: iPad 8 h, los demás 48 h ───────────────────────
  var ultimo = 0;
  function actividad() { var t = Date.now(); if (t - ultimo > 20000) { ultimo = t; if (leerSesion()) ls.set(K.act, String(t)); } }
  function vencida(s) { var a = Number(ls.get(K.act)) || 0; return !!(s && a && Date.now() - a > limiteDe(s)); }
  var avisoTiempo = function (s) { return 'Tu sesión se cerró porque ' + (s && s.clave_rol === 'ipad' ? 'el iPad estuvo 8 horas' : 'el aparato estuvo 48 horas') + ' sin usarse. Vuelve a entrar con tu PIN.'; };
  function revisarHora() { var s = leerSesion(); if (s && vencida(s) && !capaAbierta()) cerrar(avisoTiempo(s)); }
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { document.addEventListener(ev, actividad, { passive: true, capture: true }); });
  setInterval(revisarHora, 30000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) revisarHora(); });

  // ── Arranque ─────────────────────────────────────────────────────────
  var sesionAlAbrir = null;
  function arrancar() {
    if (SIN_SERVIDOR) return aplicar({ id: 'PRF-000', usuario: 'Demo', nombre: 'Demo', rol: 'Dueño', clave_rol: 'dueno', modulos: [], colab: null });
    var s = leerSesion(), aviso = '';
    if (s && vencida(s)) { aviso = avisoTiempo(s); sesionAlAbrir = s; seguirAqui = true; ls.del(K.sesion); s = null; }
    if (!s) return pantallaEntrar(aviso);
    sesionAlAbrir = s;
    actividad();
    aplicar(s);
    refrescar(s);
  }
  // Al abrir cada página: el servidor dice qué ve ahora este perfil (un dueño pudo cambiar sus accesos o reiniciar su PIN)
  function refrescar(s) {
    api('consent_perf_yo', { sesion: s.token }).then(function (r) {
      var antes = JSON.stringify([s.usuario, s.rol, s.clave_rol, s.modulos]);
      var n = Object.assign({}, s, { usuario: r.usuario, nombre: r.nombre, rol: r.rol, clave_rol: r.clave_rol, modulos: r.modulos });
      if (JSON.stringify([n.usuario, n.rol, n.clave_rol, n.modulos]) === antes) return;
      ls.set(K.sesion, JSON.stringify(n)); sesionAlAbrir = n;
      if (!capaAbierta()) aplicar(n);
    }).catch(function (x) { if (SIN_SESION.test(x.message) && !capaAbierta()) cerrar(AVISO_CERRADA); });
  }
  // ── Avance guardado de un formulario (Luis, 20/11): si sales a medias y regresas al mismo registro, sigue ahí.
  // Vive en esta pestaña y es de quien lo empezó. YP.avance(form, clave) → { restaurar() → true si había, borrar() }
  function avance(form, clave) {
    var k = 'yp_borr_' + PAG + '_' + clave + '_' + ((leerSesion() || {}).id || 'x');
    var campos = function () { return [].slice.call(form.querySelectorAll('input,textarea,select')).filter(function (e) { return e.id && e.type !== 'file' && e.type !== 'password'; }); };
    var leerV = function () { var o = {}; campos().forEach(function (e) { o[e.id] = (e.type === 'checkbox' || e.type === 'radio') ? e.checked : e.value; }); return o; };
    var base = JSON.stringify(leerV());
    var guardar = function () { try { var v = JSON.stringify(leerV()); if (v === base) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (x) {} };
    if (form._ypAvance) { form.removeEventListener('input', form._ypAvance); form.removeEventListener('change', form._ypAvance); }
    form._ypAvance = guardar; form.addEventListener('input', guardar); form.addEventListener('change', guardar);
    return {
      restaurar: function () {
        var o = null; try { o = JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (x) {}
        if (!o) return false;
        campos().forEach(function (e) { if (!(e.id in o)) return; if (e.type === 'checkbox' || e.type === 'radio') e.checked = !!o[e.id]; else e.value = o[e.id]; });
        return true;
      },
      borrar: function () { try { sessionStorage.removeItem(k); } catch (x) {} base = JSON.stringify(leerV()); },
    };
  }
  // ── Fotos (Luis, 20/11): en todo campo de fotos del equipo, "Tomar foto" (abre la cámara) o "Adjuntar foto" (galería).
  // Se van juntando; cada una se puede quitar. Las páginas leen la lista con YP.fotos(input) y la vacían con YP.fotosLimpiar(input).
  function mejorarFotos(inp) {
    if (inp._ypFotos) return;
    inp._ypFotos = [];
    var caja = document.createElement('div'); caja.className = 'yp-fotos';
    caja.innerHTML = '<div class="yp-fotos-bt"><button type="button" data-c="1">📷 Tomar foto</button><button type="button">🖼️ Adjuntar foto</button></div><div class="yp-fotos-l" aria-live="polite"></div>';
    var cam = document.createElement('input'); cam.type = 'file'; cam.accept = 'image/*'; cam.setAttribute('capture', 'environment'); cam.hidden = true; cam.tabIndex = -1;
    inp.hidden = true; inp.tabIndex = -1;
    inp.parentNode.insertBefore(caja, inp.nextSibling); caja.appendChild(cam);
    var lista = caja.querySelector('.yp-fotos-l');
    inp._ypPintar = function () {
      lista.innerHTML = '';
      inp._ypFotos.forEach(function (f, i) {
        var d = document.createElement('div'); d.className = 'yp-foto';
        var im = document.createElement('img'); im.alt = 'Foto ' + (i + 1); im.src = URL.createObjectURL(f); im.onload = function () { URL.revokeObjectURL(im.src); };
        var x = document.createElement('button'); x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'Quitar foto ' + (i + 1));
        x.onclick = function (e) { e.preventDefault(); inp._ypFotos.splice(i, 1); inp._ypPintar(); inp.dispatchEvent(new Event('change', { bubbles: true })); };
        d.appendChild(im); d.appendChild(x); lista.appendChild(d);
      });
    };
    var sumar = function (el) { [].slice.call(el.files || []).forEach(function (f) { inp._ypFotos.push(f); }); el.value = ''; inp._ypPintar(); };
    caja.querySelector('.yp-fotos-bt').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return; e.preventDefault();
      (b.getAttribute('data-c') ? cam : inp).click();
    });
    cam.addEventListener('change', function (e) { e.stopPropagation(); sumar(cam); inp.dispatchEvent(new Event('change', { bubbles: true })); });
    inp.addEventListener('change', function () { if (inp.files && inp.files.length) sumar(inp); });
  }
  function buscarFotos(raiz) { [].slice.call((raiz || document).querySelectorAll('input[type=file][accept^="image"]:not([capture])')).forEach(mejorarFotos); }
  try { new MutationObserver(function () { buscarFotos(); }).observe(document.documentElement, { childList: true, subtree: true }); } catch (e) {}
  var fotosDe = function (inp) { if (!inp) return []; if (!inp._ypFotos) mejorarFotos(inp); return inp._ypFotos.slice(); };
  var fotosLimpiar = function (inp) { if (inp && inp._ypFotos) { inp._ypFotos = []; inp._ypPintar(); } if (inp) inp.value = ''; };

  // ── WhatsApp libre (Luis, 22/11): botón para escribirle a una clienta (al tutor si es menor), con un saludo que se puede borrar.
  // No se guarda nada. YP.whatsapp(contenedor, idClienta) pone el botón; pide el número antes, para que el toque abra WhatsApp directo.
  var WA_CACHE = {};
  function whatsapp(caja, id) {
    if (!caja) return;
    caja.innerHTML = '';
    if (!id) return;
    var a = document.createElement('a'); a.className = 'yp-wa'; a.target = '_blank'; a.rel = 'noopener';
    a.setAttribute('aria-disabled', 'true'); a.textContent = '💬 Enviar WhatsApp…';
    caja.appendChild(a);
    var k = String(id).toUpperCase();
    (WA_CACHE[k] || (WA_CACHE[k] = api('consent_wa_numero', { id: id, sesion: (leerSesion() || {}).token }).catch(function (x) { delete WA_CACHE[k]; throw x; }))).then(function (d) {
      if (caja.firstChild !== a) return;
      if (!d.wa) { a.textContent = 'Sin WhatsApp registrado'; return; }
      a.href = d.link; a.removeAttribute('aria-disabled');
      a.textContent = '💬 Enviar WhatsApp' + (d.menor ? ' a ' + (d.nombre || 'su tutor') + (d.parentesco ? ' (' + String(d.parentesco).toLowerCase() + ')' : ' (tutor)') : '');
    }).catch(function (x) { if (caja.firstChild === a) a.textContent = /acceso/i.test(x.message) ? 'WhatsApp: tu perfil no tiene acceso' : 'No se pudo cargar el WhatsApp'; });
  }

  window.YP = { sesion: leerSesion, cambiar: function () { cerrar(''); }, puede: function (m) { return puede(leerSesion(), m); }, avance: avance, fotos: fotosDe, fotosLimpiar: fotosLimpiar, whatsapp: whatsapp };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { arrancar(); buscarFotos(); }); else { arrancar(); buscarFotos(); }
})();

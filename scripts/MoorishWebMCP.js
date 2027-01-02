// The Moorish Times WebMCP tools — v1.4
// Registers tools for in-browser AI agents through the WebMCP API
// (https://webmachinelearning.github.io/webmcp/). The tools are the public MCP server's own
// (https://mcp.moorish.cloud/mcp): their names, descriptions and input schemas come from its
// /mcp/tools, read once the page has loaded, and each call is forwarded to it, so the page and
// the server never drift. read_current_page reads the piece the user is on. fill_contact_form is
// the Contact form itself, described by its toolname attributes in Webflow: the browser fills it,
// the reader ticks the reCAPTCHA and sends, and this script tells the agent how that went. On
// every other page, fill_contact_form gives the address of the Contact page.
// Does nothing in browsers without document.modelContext (or the older
// navigator.modelContext), so it is safe to load site-wide.

(function () {
  var mc = document.modelContext || navigator.modelContext;
  if (!mc || typeof mc.registerTool !== 'function') return;

  var SITE = 'https://moorishtimes.com';
  var MCP = 'https://mcp.moorish.cloud/mcp';
  var nextId = 1;

  // The server answers Streamable HTTP as a one-event SSE stream.
  function rpc(method, params) {
    return fetch(MCP, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: nextId++, method: method, params: params || {} })
    }).then(function (r) {
      if (!r.ok) throw new Error('The Moorish Times MCP server answered ' + r.status);
      return r.text();
    }).then(function (body) {
      var line = body.split('\n').filter(function (l) { return l.indexOf('data: ') === 0; }).pop();
      var msg = JSON.parse(line ? line.slice(6) : body);
      if (msg.error) throw new Error(msg.error.message);
      return msg.result;
    });
  }

  // A tool result's structured JSON when the server sent it, otherwise its text.
  function unwrap(result) {
    if (result.isError) throw new Error((result.content && result.content[0] && result.content[0].text) || 'Tool error');
    if (result.structuredContent) return result.structuredContent;
    var text = (result.content || []).map(function (c) { return c.text || ''; }).join('\n');
    try { return JSON.parse(text); } catch (e) { return { text: text }; }
  }

  function register(tool) {
    // Older builds return nothing instead of a Promise.
    Promise.resolve().then(function () { return mc.registerTool(tool); }).catch(function (e) {
      if (window.console) console.warn('MoorishWebMCP: ' + tool.name + ' not registered', e);
    });
  }

  function mirror(def) {
    register({
      name: def.name,
      title: def.title || def.name,
      description: def.description + ' (The Moorish Times, moorishtimes.com)',
      inputSchema: def.inputSchema,
      annotations: def.annotations,
      execute: function (input) {
        return rpc('tools/call', { name: def.name, arguments: input || {} }).then(unwrap);
      }
    });
  }

  function isPiece(path) {
    return /^\/((en|ar)\/)?(news|articles)\/[^/]+\/?$/.test(path);
  }

  register({
    name: 'read_current_page',
    title: 'Read this page',
    description: 'The Moorish Times page the user is reading, as clean Markdown with title, date, tags, body and references. On a listing or other page, returns its URL and title only. When quoting, cite the page URL.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    execute: function () {
      var path = location.pathname;
      if (!isPiece(path)) return Promise.resolve({ url: SITE + path, title: document.title });
      // no-store: the HTML responses only vary on Accept-Encoding, so the browser cache
      // would otherwise hand back the page already loaded at this URL.
      return fetch(SITE + path, { headers: { accept: 'text/markdown' }, cache: 'no-store' }).then(function (r) {
        if (!r.ok) throw new Error('page ' + r.status);
        return r.text().then(function (markdown) { return { url: SITE + path, markdown: markdown }; });
      });
    }
  });

  var form = document.getElementById('wf-form-Contact-Form');
  if (form) {
    // Without an answer here, the browser tells the agent that the form failed even when it was sent.
    form.addEventListener('submit', function (e) {
      if (!e.agentInvoked || !e.respondWith) return;
      e.preventDefault();
      var box = form.parentNode;
      var shown = function (name) {
        var el = box.querySelector(name);
        return el && getComputedStyle(el).display !== 'none';
      };
      e.respondWith(new Promise(function (resolve) {
        var timer = setInterval(function () {
          var sent = shown('.w-form-done');
          if (!sent && !shown('.w-form-fail')) return;
          clearInterval(timer);
          resolve(sent
            ? { sent: true, next: 'The reader sent the message.' }
            : { sent: false, next: 'The form was not sent. The reader sees why on the page.' });
        }, 250);
      }));
    });
  } else {
    register({
      name: 'fill_contact_form',
      title: 'Fill the Contact form',
      description: 'Where to write to The Moorish Times by its Contact form. Returns the page to open; there, this tool fills the form for the reader to check and send. Agents can also send the same message with their own tool: send_to_newsroom on the MCP server, or POST /newsroom (see https://moorishtimes.com/auth.md).',
      inputSchema: { type: 'object', properties: {} },
      annotations: { readOnlyHint: true },
      execute: function () {
        var edition = /^\/(?:en|ar)(?=\/|$)/.exec(location.pathname);
        var url = SITE + (edition ? edition[0] : '') + '/contact';
        return Promise.resolve({ filled: false, url: url, next: 'Open ' + url + ' and call fill_contact_form there.' });
      }
    });
  }

  var ready = new Promise(function (resolve) {
    if (document.readyState === 'complete') resolve();
    else window.addEventListener('load', resolve);
  }).then(function () {
    return fetch(MCP + '/tools');
  }).then(function (r) {
    if (!r.ok) throw new Error('tools ' + r.status);
    return r.json();
  }).then(function (list) {
    list.tools.forEach(mirror);
  }).catch(function (e) {
    if (window.console) console.warn('MoorishWebMCP: tool list unavailable', e);
  });
  if (mc.waitForToolsUntil) mc.waitForToolsUntil(ready);
})();

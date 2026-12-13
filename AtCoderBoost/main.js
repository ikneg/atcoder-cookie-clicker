Game.registerMod('AtCoderBoost', {init() {
  const selected = 'AtCoderBoost.active', week = 604800
  const validId = id => /^[A-Za-z0-9_]+$/.test(id)
  let user = '', revision = 0, timerId, busy = false
  const key = id => 'AtCoderBoost.'+id+'.v1'
  const now = () => Date.now()/1000
  const day = t => Math.floor((t+32400)/86400)
  const monday = d => d-(d+3)%7
  const hud = document.createElement('div')
  hud.style.cssText = 'position:fixed;bottom:5px;left:5px;z-index:100000;background:#171009dd;color:white;padding:5px;font:13px/1.4 sans-serif;white-space:pre;pointer-events:auto;cursor:pointer'
  document.body.appendChild(hud)
  let s, status = '履歴取得中', last = performance.now(), saved = last
  function store(next) {
    localStorage.setItem(key(user), JSON.stringify(next))
    s = next
    saved = performance.now()
  }
  function select(id) {
    const state = JSON.parse(localStorage.getItem(key(id))) ||
      {start:now(), from:0, seen:{}, days:{}, extra:0, ms:0}
    // Older saves only recorded the accumulated boost.
    state.combo ??= state.ms > 0 ? 1 : 0
    localStorage.setItem(key(id), JSON.stringify(state))
    localStorage.setItem(selected,id)
    user = id
    s = state
    saved = last = performance.now()
    revision++
  }
  s = {ms:0, extra:0, days:{}}
  try {
    const id = localStorage.getItem(selected)
    if (id && validId(id)) select(id)
  } catch {
    hud.textContent = 'AtCoder 保存データを確認してください'
    return
  }
  const mult = () => (50+s.extra)/50
  function tick() {
    const t = performance.now()
    if (s.ms) {
      s.ms = Math.max(0,s.ms-(t-last))
      if (!s.ms) {
        s.extra = 0
        s.combo = 0
        Game.recalculateGains = 1
      }
      if (!s.ms || t-saved >= 1000) flush()
    }
    last = t
  }
  function flush() {
    try { if (user) store(s) } catch { status = '保存エラー' }
  }
  window.addEventListener('pagehide', () => { tick(); flush() })
  hud.title = 'クリックしてAtCoder IDを変更'
  hud.onclick = () => {
    Game.Prompt('<h3>AtCoder IDの変更</h3><div class="block">初ACの履歴とブーストはIDごとに保存されます。</div>'+
      '<input id="acBoostId" type="text" value="'+user+'"><div class="warning" id="acBoostError"></div>',
      [['切り替える',"Game.mods.AtCoderBoost.changeId()"],'キャンセル'])
  }
  this.changeId = () => {
    const id = document.getElementById('acBoostId').value.trim()
    const error = document.getElementById('acBoostError')
    if (!validId(id)) {
      error.textContent = '半角英数字と _ で入力してください'
      return
    }
    if (id !== user) {
      try {
        tick()
        if (user) store(s)
        select(id)
      } catch {
        error.textContent = '保存できませんでした'
        return
      }
      Game.recalculateGains = 1
      status = '履歴取得中'
      retry = 30000
      clearTimeout(timerId)
      if (!busy) poll()
    }
    Game.ClosePrompt()
  }
  let live = false
  Game.registerHook('cps', cps => live ? cps*mult() : cps)
  Game.registerHook('logic', () => {
    if (!live) { live = true; Game.recalculateGains = 1 }
    tick()
    if (!user) { hud.textContent = 'AtCoder Boost  [IDを設定]'; return }
    const n = Math.ceil(s.ms/1000)
    const count = (s.days[monday(day(now()))] || []).length
    const line = user+' ×'+mult()+'  残り '+Math.floor(n/60)+'分'+n%60+'秒\n'+
      s.combo+'コンボ  次のボーナスまであと'+(5-s.combo%5)+'問\n今週 '+count+'日  '+status+'  [ID変更]'
    if (hud.textContent !== line) hud.textContent = line
  })

  let nextRequest = 0
  async function get(path) {
    await new Promise(r => setTimeout(r, Math.max(0,nextRequest-Date.now())))
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 25000)
    try {
      const res = await fetch('https://kenkoooo.com/atcoder/'+path,
        {signal:ctrl.signal, cache:'no-store', credentials:'omit'})
      if (!res.ok) throw Error('HTTP '+res.status)
      return await res.json()
    } finally {
      clearTimeout(timer)
      nextRequest = Date.now()+1500
    }
  }
  let retry = 30000
  async function poll() {
    busy = true
    const current = revision
    const open = now(), first = {}, seen = {...s.seen}
    let from = s.from
    try {
      while (true) {
        const rows = await get('atcoder-api/v3/user/submissions?user='+encodeURIComponent(user)+'&from_second='+from)
        if (current !== revision) return
        if (!Array.isArray(rows)) throw Error('submissions')
        let end = from
        for (const {problem_id:p, epoch_second:t, result} of rows) {
          if (!p || !Number.isInteger(t) || !result) throw Error('submission')
          end = Math.max(end,t)
          if (result === 'AC' && !seen[p]) first[p] = Math.min(first[p] ?? Infinity,t)
        }
        if (rows.length < 500) break
        if (end <= from) throw Error('pagination')
        from = end
      }
      const ac = Object.entries(first).sort((a,b) => a[1]-b[1])
      const valid = t => t >= s.start && open-t <= week
      let models
      if (ac.some(([,t]) => valid(t))) {
        models = await get('resources/problem-models.json')
        if (current !== revision) return
        if (!models || typeof models !== 'object' || Array.isArray(models) ||
            !Object.keys(models).length) throw Error('models')
      }
      tick()
      const next = {...s, seen, days:{...s.days}, from:Math.max(0,Math.floor(open)-2*week)}
      for (const [p,t] of ac) {
        seen[p] = 1
        if (t < s.start) continue
        const d = day(t), w = monday(d), days = next.days[w] || []
        const fresh = !days.includes(d)
        if (fresh) next.days[w] = [...days,d]
        if (!valid(t)) continue
        const raw = models[p]?.difficulty
        const diff = Number.isFinite(raw) ?
          Math.round(raw < 400 ? 400*Math.exp(raw/400-1) : raw) : 0
        next.combo++
        const bonus = next.combo % 5 === 0
        next.extra += (50+diff)*next.combo*(bonus ? 2 : 1)
        if (bonus) next.ms += 600000
        next.ms += 300000+6000*diff
        if (fresh && days.length === 1) next.ms += 300000
      }
      const changed = next.extra !== s.extra
      store(next)
      if (changed) Game.recalculateGains = 1
      status = '同期済み'
      retry = 30000
      timerId = setTimeout(poll,60000)
    } catch (e) {
      if (current !== revision) return
      console.warn('AtCoderBoost',e)
      status = '同期失敗・再試行待ち'
      timerId = setTimeout(poll,retry)
      retry = Math.min(600000,retry*2)
    } finally {
      busy = false
      if (current !== revision) poll()
    }
  }
  if (user) poll()
}})

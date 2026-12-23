import DATA from './data.mjs?v=20261222c'
import { csvBase64 as PRESET_CSV_B64 } from './preset-data.mjs?v=20261224a'

const $ = s => document.querySelector(s)
const stage = $('#stage')
const cover = $('#cover')
const section = $('#section')
const sectionBg = $('.section-bg')
const coverTitle = $('#cover-title')
const entries = $('#cover-entries')
const navMask = $('#nav-mask')
const navList = $('#nav-list')
const navHint = $('#nav-hint')
const pageEl = $('#page')
const backBtn = $('#back')
const rippleLayer = $('#ripple-layer')
const coverCanvas = $('#cover-particles')
const coverCtx = coverCanvas.getContext('2d')
const manageDlg = $('#manage')
const manageMsg = $('#manage-msg')
const coverPick = $('#pick-coverBg')
const sectionPick = $('#pick-sectionBg')
const csvPick = $('#pick-dataCsv')
const photosPick = $('#pick-photos')
const hotspotOnlyBox = $('#cover-hotspot-only')

const uploads = { coverBg: null, sectionBg: null }
let sectionsData = DATA.sections
let csvData = null
let photoFiles = {}
const photoUrls = new Map()
const defaultHotspots = [
  { x: 572, y: 545, w: 775, h: 120 },
  { x: 572, y: 735, w: 775, h: 120 }
]
const BG_LABELS = { coverBg: '首页背景', sectionBg: '内容页背景' }
let dbPromise = null

const IDLE_LIMIT = 120000
const SCROLL_SMOOTH = 85
const HINT_IDLE_DELAY = 3500

let scale = 1
let currentSection = -1
let currentItem = 0
let idleHandle = null
let lastActive = 0
let hintTimer = null

const navState = {
  y: 0,
  target: 0,
  min: 0,
  max: 0,
  dragging: false,
  moved: false,
  startY: 0,
  startTarget: 0,
  lastY: 0,
  lastT: 0,
  velocity: 0,
  suppressClick: false
}

function fit() {
  const w = window.innerWidth
  const h = window.innerHeight
  scale = Math.min(w / 1920, h / 1080)
  const ox = (w - 1920 * scale) / 2
  const oy = (h - 1080 * scale) / 2
  stage.style.transform = `translate(${ox}px,${oy}px) scale(${scale})`
}

function stagePoint(clientX, clientY) {
  const r = stage.getBoundingClientRect()
  return { x: (clientX - r.left) / scale, y: (clientY - r.top) / scale }
}

function clampTarget() {
  navState.target = Math.max(navState.min, Math.min(navState.max, navState.target))
}

function computeNavBounds() {
  const maskHeight = navMask.clientHeight
  const listHeight = navList.scrollHeight
  navState.min = Math.min(0, maskHeight - listHeight)
  navState.max = 0
  clampTarget()
}

function showNavHint() {
  navHint.classList.remove('hide')
}

function hideNavHint() {
  navHint.classList.add('hide')
}

function scheduleNavHint() {
  clearTimeout(hintTimer)
  hintTimer = setTimeout(() => {
    if (currentSection >= 0) showNavHint()
  }, HINT_IDLE_DELAY)
}

function interruptNavHint() {
  hideNavHint()
  scheduleNavHint()
}

let lastTick = 0
function tick(now) {
  const dt = Math.min(64, Math.max(1, now - lastTick || 16))
  lastTick = now
  const diff = navState.target - navState.y
  if (Math.abs(diff) > 0.05) {
    const k = 1 - Math.exp(-dt / SCROLL_SMOOTH)
    navState.y += diff * k
    navList.style.transform = `translate3d(0,${navState.y.toFixed(2)}px,0)`
  } else if (navState.y !== navState.target) {
    navState.y = navState.target
    navList.style.transform = `translate3d(0,${navState.y.toFixed(2)}px,0)`
  }
  requestAnimationFrame(tick)
}

function startIdle() {
  stopIdle()
  lastActive = performance.now()
  idleHandle = setInterval(() => {
    if (currentSection < 0) return
    if (manageDlg.open) {
      lastActive = performance.now()
      return
    }
    if (performance.now() - lastActive >= IDLE_LIMIT) showCover()
  }, 1000)
}

function stopIdle() {
  if (idleHandle) {
    clearInterval(idleHandle)
    idleHandle = null
  }
}

function touchActivity() {
  if (currentSection >= 0) lastActive = performance.now()
}

function updateActive() {
  Array.from(navList.children).forEach((el, i) => el.classList.toggle('on', i === currentItem))
}

function resolvePhoto(photo) {
  if (!photo) return ''
  if (photoUrls.has(photo)) return photoUrls.get(photo)
  const base = String(photo).split(/[\\/]/).pop()
  if (photoUrls.has(base)) return photoUrls.get(base)
  return photo
}

function renderPage() {
  const sec = sectionsData[currentSection]
  const page = sec.items[currentItem].page
  pageEl.classList.remove('enter')
  pageEl.replaceChildren()

  if (page.image) {
    const wrap = document.createElement('div')
    wrap.className = 'page-image'
    const img = document.createElement('img')
    img.src = page.image
    img.alt = page.title || ''
    wrap.append(img)
    pageEl.append(wrap)
    void pageEl.offsetWidth
    pageEl.classList.add('enter')
    return
  }

  const head = document.createElement('div')
  head.className = 'page-head'
  const h2 = document.createElement('h2')
  h2.textContent = page.title
  const p = document.createElement('p')
  p.textContent = page.subtitle
  head.append(h2, p)

  const photoSvg = '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="17" r="9" fill="currentColor"/><path d="M8 43c1.8-9.5 8-14 16-14s14.2 4.5 16 14z" fill="currentColor"/></svg>'

  if (page.person) {
    const personCfg = page.person
    const personEl = document.createElement('div')
    personEl.className = 'person'
    if (personCfg.role) {
      const roleEl = document.createElement('div')
      roleEl.className = 'person-role'
      roleEl.textContent = personCfg.role
      personEl.append(roleEl)
    }
    const photoEl = document.createElement('div')
    photoEl.className = 'person-photo'
    const resolvedPhoto = resolvePhoto(personCfg.photo)
    if (resolvedPhoto) {
      const img = document.createElement('img')
      img.src = resolvedPhoto
      img.alt = personCfg.role || ''
      img.onerror = () => { photoEl.innerHTML = photoSvg }
      photoEl.append(img)
    } else {
      photoEl.innerHTML = photoSvg
    }
    personEl.append(photoEl)
    const bioTexts = Array.isArray(personCfg.bio) ? personCfg.bio : (personCfg.bio ? [personCfg.bio] : [])
    if (bioTexts.length) {
      const bioEl = document.createElement('div')
      bioEl.className = 'person-bio'
      bioTexts.forEach(text => {
        const para = document.createElement('p')
        para.textContent = text
        bioEl.append(para)
      })
      personEl.append(bioEl)
    }
    if (personCfg.roster && personCfg.roster.length) {
      const rosterEl = document.createElement('div')
      rosterEl.className = 'person-roster'
      personCfg.roster.forEach(line => {
        const row = document.createElement('div')
        row.className = 'roster-line'
        const roleSpan = document.createElement('b')
        roleSpan.textContent = (line.role || '') + '：'
        const textSpan = document.createElement('span')
        textSpan.className = 'roster-names'
        const names = String(line.text || '').trim().split(/\s+/).filter(Boolean)
        if (!names.length) {
          textSpan.textContent = ''
        } else {
          names.forEach(name => {
            const nameSpan = document.createElement('span')
            nameSpan.className = 'roster-name'
            nameSpan.textContent = name
            textSpan.append(nameSpan)
          })
        }
        row.append(roleSpan, textSpan)
        rosterEl.append(row)
      })
      personEl.append(rosterEl)
    }
    if (page.period) {
      const periodEl = document.createElement('div')
      periodEl.className = 'person-period'
      periodEl.textContent = String(page.period).trim().replace(/^[（(]\s*/, '').replace(/\s*[）)]$/, '')
      personEl.append(periodEl)
    }
    pageEl.append(head, personEl)
    void pageEl.offsetWidth
    pageEl.classList.add('enter')
    return
  }

  const cards = document.createElement('div')
  cards.className = 'cards'
  for (const c of page.cards || []) {
    const card = document.createElement('article')
    card.className = 'card'
    const photo = document.createElement('div')
    photo.className = 'card-photo'
    if (c.photo) {
      const img = document.createElement('img')
      img.src = c.photo
      img.alt = c.name || ''
      img.onerror = () => { photo.innerHTML = photoSvg }
      photo.append(img)
    } else {
      photo.innerHTML = photoSvg
    }
    const info = document.createElement('div')
    info.className = 'card-info'
    const name = document.createElement('div')
    name.className = 'name'
    name.textContent = c.name || ''
    const role = document.createElement('div')
    role.className = 'role'
    role.textContent = c.role || ''
    info.append(name, role)
    if (c.bio) {
      const bio = document.createElement('p')
      bio.className = 'bio'
      bio.textContent = c.bio
      info.append(bio)
    }
    card.append(photo, info)
    cards.append(card)
  }
  pageEl.append(head, cards)
  void pageEl.offsetWidth
  pageEl.classList.add('enter')
}

function buildNav(sectionIndex) {
  const sec = sectionsData[sectionIndex]
  navList.replaceChildren()
  const dateRe = /^(\d{4})年(\d{1,2})月$/
  const makeDateCol = (m, kind) => {
    const col = document.createElement('span')
    col.className = 'date-col' + (kind ? ' ' + kind : '')
    const yRow = document.createElement('span')
    yRow.className = 'date-row year-row'
    const y = document.createElement('span'); y.className = 'd-year'; y.textContent = m[1]
    const yu = document.createElement('span'); yu.className = 'd-unit'; yu.textContent = '年'
    yRow.append(y, yu)
    const mRow = document.createElement('span')
    mRow.className = 'date-row month-row'
    const mo = document.createElement('span'); mo.className = 'd-month'; mo.textContent = m[2]
    const mu = document.createElement('span'); mu.className = 'd-unit'; mu.textContent = '月'
    mRow.append(mo, mu)
    col.append(yRow, mRow)
    return col
  }
  sec.items.forEach((item, i) => {
    const wrap = document.createElement('div')
    const lines = item.lines || [item.label]
    const firstDate = item.lines && lines.length === 2 ? lines[0].match(dateRe) : null
    const isDateRange = !!firstDate
    wrap.className = 'nav-item' + (item.lines ? ' two' : '') + (isDateRange ? ' dates' : '') + (i === currentItem ? ' on' : '')
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'nav-btn'
    if (isDateRange) {
      btn.append(makeDateCol(firstDate, 'start'))
      const sep = document.createElement('i')
      sep.className = 'sep'
      btn.append(sep)
      const secondDate = lines[1].match(dateRe)
      if (secondDate) {
        btn.append(makeDateCol(secondDate, 'end'))
      } else {
        const otherCol = document.createElement('span')
        otherCol.className = 'date-col other'
        const other = document.createElement('span')
        other.className = 'd-other'
        other.textContent = lines[1]
        otherCol.append(other)
        btn.append(otherCol)
      }
    } else {
      lines.forEach((line, li) => {
        if (li) {
          const sep = document.createElement('i')
          sep.className = 'sep'
          btn.append(sep)
        }
        const span = document.createElement('span')
        span.textContent = line
        btn.append(span)
      })
    }
    btn.addEventListener('click', () => {
      if (navState.suppressClick) {
        navState.suppressClick = false
        return
      }
      interruptNavHint()
      btn.classList.remove('trigger')
      void btn.offsetWidth
      btn.classList.add('trigger')
      setTimeout(() => btn.classList.remove('trigger'), 560)
      if (i !== currentItem) {
        currentItem = i
        updateActive()
        renderPage()
      }
    })
    wrap.append(btn)
    navList.append(wrap)
  })
  navState.target = 0
  navState.y = 0
  navList.style.transform = 'translate3d(0,0,0)'
  computeNavBounds()
  requestAnimationFrame(computeNavBounds)
}

function enterSection(index) {
  currentSection = index
  currentItem = 0
  buildNav(index)
  renderPage()
  cover.classList.remove('show')
  section.classList.add('show')
  showNavHint()
  scheduleNavHint()
  startIdle()
}

function showCover() {
  currentSection = -1
  clearTimeout(hintTimer)
  hideNavHint()
  stopIdle()
  section.classList.remove('show')
  cover.classList.remove('show')
  void cover.offsetWidth
  cover.classList.add('show')
}

const coverCfg = DATA.cover || {}
let hotspotOnly = !!coverCfg.hotspotsOnly
const titleText = coverCfg.title || ''
coverTitle.textContent = titleText
coverTitle.hidden = true
document.title = DATA.appTitle || titleText || ''

let entryList = []
let entryButtons = []
function buildEntries() {
  entryList = (coverCfg.entries && coverCfg.entries.length ? coverCfg.entries : sectionsData.map(s => ({ text: s.entry || '' })))
  entries.replaceChildren()
  entryButtons = []
  entryList.slice(0, sectionsData.length).forEach((entry, i) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'entry-btn'
    btn.textContent = entry.text || sectionsData[i]?.entry || sectionsData[i]?.navTitle || ''
    btn.addEventListener('click', () => enterSection(i))
    entries.append(btn)
    entryButtons.push(btn)
  })
}

function applyCoverBg() {
  const url = uploads.coverBg?.url || coverCfg.image || ''
  const imageMode = !!url
  const showTitle = imageMode && !!titleText && !hotspotOnly
  cover.classList.toggle('image-cover', imageMode)
  cover.classList.toggle('hotspot-only', imageMode && hotspotOnly)
  cover.classList.toggle('has-title', showTitle)
  coverTitle.hidden = !showTitle
  cover.style.backgroundImage = imageMode ? `url("${url}")` : ''
  entryButtons.forEach((btn, i) => {
    const h = imageMode ? (entryList[i]?.hotspot || defaultHotspots[i]) : null
    if (h) {
      btn.style.left = h.x + 'px'
      btn.style.top = h.y + 'px'
      btn.style.width = h.w + 'px'
      btn.style.height = h.h + 'px'
      btn.setAttribute('aria-label', btn.textContent)
    } else {
      btn.style.left = ''
      btn.style.top = ''
      btn.style.width = ''
      btn.style.height = ''
    }
  })
}

function applySectionBg() {
  const url = uploads.sectionBg?.url || DATA.sectionBackground || ''
  sectionBg.classList.toggle('has-image', !!url)
  sectionBg.style.backgroundImage = url ? `url("${url}")` : ''
}

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open('ListShowcase', 2)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains('assets')) db.createObjectStore('assets')
        if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos')
      }
      req.onerror = () => reject(req.error)
      req.onsuccess = () => resolve(req.result)
    })
  }
  return dbPromise
}

async function dbGet(key, store = 'assets') {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const r = db.transaction(store).objectStore(store).get(key)
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}

async function dbPut(key, value, store = 'assets') {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite')
    tx.objectStore(store).put(value, key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

async function dbDel(key, store = 'assets') {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite')
    tx.objectStore(store).delete(key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false
  const src = String(text || '').replace(/^\uFEFF/, '')
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(field)
      field = ''
      if (row.some(c => c.trim() !== '')) rows.push(row)
      row = []
    } else {
      field += ch
    }
  }
  row.push(field)
  if (row.some(c => c.trim() !== '')) rows.push(row)
  return rows
}

function csvToSections(text) {
  const rows = parseCsv(text)
  if (rows.length < 2) throw new Error('CSV 至少需要表头和一行数据')
  const headers = rows[0].map(h => h.trim())
  const idx = name => headers.indexOf(name)
  for (const reqCol of ['板块', '条目', '职务标题', '照片', '简介', '职务名单']) {
    if (idx(reqCol) === -1) throw new Error('CSV 缺少列：' + reqCol)
  }
  const get = (row, name) => {
    const i = idx(name)
    return i === -1 ? '' : String(row[i] ?? '').trim()
  }
  const sections = []
  const sectionMap = new Map()
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r]
    const secKey = get(row, '板块') || String(sections.length + 1)
    let sec = sectionMap.get(secKey)
    if (!sec) {
      sec = { id: secKey, navTitle: get(row, '板块名称') || ('板块 ' + secKey), items: [] }
      sectionMap.set(secKey, sec)
      sections.push(sec)
    }
    const entryText = get(row, '条目') || ('第' + (sec.items.length + 1) + '项')
    const lines = entryText.split('|').map(x => x.trim()).filter(Boolean)
    const bioRaw = get(row, '简介')
    const bio = bioRaw ? bioRaw.split(/\s*\|\s*|\r?\n+/).map(x => x.trim()).filter(Boolean) : []
    const rosterRaw = get(row, '职务名单')
    const roster = rosterRaw
      ? rosterRaw.split(/\s*[;；]\s*/).map(x => x.trim()).filter(Boolean).map(line => {
          const m = line.match(/^([^:：]+)[:：]\s*(.*)$/)
          return m ? { role: m[1].trim(), text: m[2].trim() } : { role: '', text: line }
        })
      : []
    if (/^第(?:一|二|三|四|五|六|七|八|九|十|十一|十二)届$/.test(entryText)) {
      for (let i = 0; i < bio.length; i++) bio[i] = bio[i].replace(/现任/g, '')
    }
    if (entryText === '第十三届') {
      const female = new Set(['汪鸿雁', '何超琼', '燕瑛'])
      roster.forEach(line => {
        line.text = line.text.split(/\s+/).map(t => female.has(t) ? t + '（女）' : t).join(' ')
      })
    }
    const page = {
      title: get(row, '标题').replace(/历届党组/g, '历任党组'),
      subtitle: get(row, '副标题'),
      person: {
        role: get(row, '职务标题'),
        photo: get(row, '照片'),
        bio,
        roster
      }
    }
    let period = get(row, '任期')
    if (!period && page.subtitle && !/党组/.test(page.subtitle)) {
      const m = page.subtitle.match(/^[（(]?\s*(\d{4}年\d{1,2}月?\s*[-—–~至]\s*\d{4}年\d{1,2}月?)\s*[）)]?\s*(.*)$/)
      if (m) {
        period = m[1].trim()
        const roles = []
        roster.forEach(line => {
          if (line.role && !roles.includes(line.role)) roles.push(line.role)
        })
        page.subtitle = roles.length ? roles.join('、') : m[2].trim()
      }
    }
    if (period) page.period = period
    const item = {
      label: lines.length > 1 ? lines.join('—') : entryText,
      page
    }
    if (lines.length > 1) item.lines = lines
    sec.items.push(item)
  }
  if (!sections.length) throw new Error('CSV 没有有效数据行')
  return sections
}

function applySections(sections) {
  sectionsData = sections
  buildEntries()
  applyCoverBg()
  updateManageUI()
  if (currentSection >= 0) {
    if (currentSection >= sectionsData.length) {
      showCover()
    } else {
      currentItem = Math.min(currentItem, sectionsData[currentSection].items.length - 1)
      buildNav(currentSection)
      renderPage()
    }
  }
}

function manageMessage(text, ok = false) {
  manageMsg.textContent = text
  manageMsg.style.color = ok ? '#237a45' : '#a00b32'
}

function updateManageUI() {
  for (const key of ['coverBg', 'sectionBg']) {
    const thumb = $('#thumb-' + key)
    const status = $('#status-' + key)
    const up = uploads[key]
    const cfg = key === 'coverBg' ? coverCfg.image : DATA.sectionBackground
    const url = up?.url || cfg || ''
    if (url) {
      thumb.classList.add('has-img')
      thumb.style.backgroundImage = `url("${url}")`
    } else {
      thumb.classList.remove('has-img')
      thumb.style.backgroundImage = ''
    }
    if (up) status.textContent = '已自定义本机图片' + (up.name ? '：' + up.name : '')
    else if (cfg) status.textContent = '使用 data.mjs 配置：' + cfg
    else status.textContent = key === 'coverBg' ? '使用内置封面' : '使用内置米色背景'
  }
  const dataThumb = $('#thumb-dataCsv')
  const dataStatus = $('#status-dataCsv')
  if (csvData) {
    dataThumb.querySelector('span').textContent = '已上传'
    dataStatus.textContent = '已自定义本机 CSV' + (csvData.name ? '：' + csvData.name : '')
  } else {
    dataThumb.querySelector('span').textContent = '默认示例'
    dataStatus.textContent = '使用 data.mjs 内置示例数据'
  }
  const photoThumb = $('#thumb-photos')
  const photoStatus = $('#status-photos')
  const photoCount = Object.keys(photoFiles).length
  photoThumb.querySelector('span').textContent = photoCount ? photoCount + ' 张' : '无照片'
  photoStatus.textContent = photoCount
    ? '已上传 ' + photoCount + ' 张照片：' + Object.keys(photoFiles).slice(0, 4).join('、') + (photoCount > 4 ? ' 等' : '')
    : '未上传，CSV 中照片列按路径读取'
  hotspotOnlyBox.checked = hotspotOnly
}

async function replaceBg(key, file) {
  if (!file) return
  if (!file.type || !file.type.startsWith('image/')) {
    manageMessage('请选择图片文件')
    return
  }
  try {
    await dbPut(key, file)
  } catch (e) {
    console.error(e)
    manageMessage('保存失败：本地存储不可用或空间不足')
    return
  }
  if (uploads[key]?.url) URL.revokeObjectURL(uploads[key].url)
  uploads[key] = { blob: file, url: URL.createObjectURL(file), name: file.name }
  if (key === 'coverBg') applyCoverBg()
  else applySectionBg()
  updateManageUI()
  manageMessage(BG_LABELS[key] + '已更新', true)
}

async function resetBg(key) {
  try {
    await dbDel(key)
    if (key === 'coverBg') await dbDel('coverHotspotOnly')
  } catch (e) {
    console.error(e)
  }
  if (uploads[key]?.url) URL.revokeObjectURL(uploads[key].url)
  uploads[key] = null
  if (key === 'coverBg') hotspotOnly = !!coverCfg.hotspotsOnly
  if (key === 'coverBg') applyCoverBg()
  else applySectionBg()
  updateManageUI()
  manageMessage(BG_LABELS[key] + '已恢复默认', true)
}

async function replaceCsv(file) {
  if (!file) return
  let text = ''
  try {
    text = await file.text()
    const sections = csvToSections(text)
    await dbPut('dataCsv', { name: file.name, text })
    csvData = { name: file.name, text }
    applySections(sections)
    manageMessage('名单数据已更新：' + file.name, true)
  } catch (e) {
    console.error(e)
    manageMessage('CSV 解析失败：' + (e && e.message ? e.message : '格式不正确'))
  }
}

async function resetCsv() {
  try {
    await dbDel('dataCsv')
  } catch (e) {
    console.error(e)
  }
  csvData = null
  applySections(DATA.sections)
  manageMessage('名单数据已恢复默认', true)
}

function refreshPhotoUrls() {
  for (const url of photoUrls.values()) URL.revokeObjectURL(url)
  photoUrls.clear()
  for (const [name, blob] of Object.entries(photoFiles)) {
    photoUrls.set(name, URL.createObjectURL(blob))
  }
}

async function replacePhotos(fileList) {
  const files = Array.from(fileList || []).filter(f => f && f.type && f.type.startsWith('image/'))
  if (!files.length) {
    manageMessage('请选择图片文件')
    return
  }
  const next = { ...photoFiles }
  for (const file of files) next[file.name] = file
  try {
    await dbPut('photoFiles', next, 'photos')
  } catch (e) {
    console.error(e)
    manageMessage('保存失败：本地存储不可用或空间不足')
    return
  }
  photoFiles = next
  refreshPhotoUrls()
  if (currentSection >= 0) renderPage()
  updateManageUI()
  manageMessage('已上传 ' + files.length + ' 张照片', true)
}

async function resetPhotos() {
  try {
    await dbDel('photoFiles', 'photos')
  } catch (e) {
    console.error(e)
  }
  photoFiles = {}
  refreshPhotoUrls()
  if (currentSection >= 0) renderPage()
  updateManageUI()
  manageMessage('已清空人物照片', true)
}

function openManage() {
  updateManageUI()
  manageMessage('')
  if (!manageDlg.open) manageDlg.showModal()
}

buildEntries()
applyCoverBg()
applySectionBg()
updateManageUI()

;(async () => {
  try {
    const [coverBlob, sectionBlob, hotspotStored, storedCsv, storedPhotos] = await Promise.all([
      dbGet('coverBg'),
      dbGet('sectionBg'),
      dbGet('coverHotspotOnly'),
      dbGet('dataCsv'),
      dbGet('photoFiles', 'photos')
    ])
    if (typeof hotspotStored === 'boolean') hotspotOnly = hotspotStored
    if (storedCsv && storedCsv.text) {
      try {
        const parsed = csvToSections(storedCsv.text)
        csvData = storedCsv
        applySections(parsed)
      } catch (e) {
        console.error('读取本地 CSV 失败', e)
      }
    }
    if (storedPhotos && typeof storedPhotos === 'object') {
      photoFiles = storedPhotos
      refreshPhotoUrls()
      if (currentSection >= 0) renderPage()
      updateManageUI()
    }
    applyCoverBg()
    updateManageUI()
    if (coverBlob) {
      uploads.coverBg = { blob: coverBlob, url: URL.createObjectURL(coverBlob), name: coverBlob.name || '' }
      applyCoverBg()
    }
    if (sectionBlob) {
      uploads.sectionBg = { blob: sectionBlob, url: URL.createObjectURL(sectionBlob), name: sectionBlob.name || '' }
      applySectionBg()
    }
    if (manageDlg.open) updateManageUI()
  } catch (e) {
    console.error('读取本地存储失败', e)
  }
  if (PRESET_CSV_B64) {
    try {
      const csvText = new TextDecoder('utf-8').decode(Uint8Array.from(atob(PRESET_CSV_B64), c => c.charCodeAt(0)))
      const parsed = csvToSections(csvText)
      photoFiles = {}
      refreshPhotoUrls()
      csvData = { name: '名单数据.csv', text: csvText }
      applySections(parsed)
    } catch (e) {
      console.error('读取本地名单数据失败', e)
    }
  }
})()

$('#manage-close').addEventListener('click', () => manageDlg.close())
manageDlg.addEventListener('cancel', e => {
  e.preventDefault()
  manageDlg.close()
})
manageDlg.addEventListener('close', () => {
  if (currentSection >= 0) lastActive = performance.now()
})
const pickInputs = { coverBg: coverPick, sectionBg: sectionPick, dataCsv: csvPick, photos: photosPick }
document.querySelectorAll('[data-pick]').forEach(btn => {
  btn.addEventListener('click', () => {
    pickInputs[btn.dataset.pick]?.click()
  })
})
document.querySelectorAll('[data-reset]').forEach(btn => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.reset
    if (key === 'dataCsv') resetCsv()
    else if (key === 'photos') resetPhotos()
    else resetBg(key)
  })
})
coverPick.addEventListener('change', () => {
  const file = coverPick.files[0]
  coverPick.value = ''
  replaceBg('coverBg', file)
})
sectionPick.addEventListener('change', () => {
  const file = sectionPick.files[0]
  sectionPick.value = ''
  replaceBg('sectionBg', file)
})
csvPick.addEventListener('change', () => {
  const file = csvPick.files[0]
  csvPick.value = ''
  replaceCsv(file)
})
photosPick.addEventListener('change', () => {
  const files = photosPick.files
  replacePhotos(files)
  photosPick.value = ''
})
hotspotOnlyBox.addEventListener('change', async () => {
  hotspotOnly = hotspotOnlyBox.checked
  applyCoverBg()
  try {
    await dbPut('coverHotspotOnly', hotspotOnly)
  } catch (e) {
    console.error(e)
    manageMessage('保存失败：本地存储不可用')
  }
})

navMask.addEventListener('pointerdown', e => {
  if (e.button !== undefined && e.button !== 0) return
  navState.dragging = true
  navState.moved = false
  navState.startY = e.clientY
  navState.startTarget = navState.target
  navState.lastY = e.clientY
  navState.lastT = performance.now()
  navState.velocity = 0
  navMask.classList.add('dragging')
  interruptNavHint()
})
window.addEventListener('pointermove', e => {
  if (!navState.dragging) return
  const dy = (e.clientY - navState.startY) / scale
  if (Math.abs(dy) > 5) navState.moved = true
  const now = performance.now()
  const dt = now - navState.lastT
  if (dt > 0) {
    const instant = ((e.clientY - navState.lastY) / scale) / dt
    navState.velocity = navState.velocity * 0.65 + instant * 0.35
  }
  navState.lastY = e.clientY
  navState.lastT = now
  navState.target = Math.max(navState.min, Math.min(navState.max, navState.startTarget + dy))
})
function endDrag() {
  if (!navState.dragging) return
  navState.dragging = false
  navMask.classList.remove('dragging')
  if (navState.moved) {
    const glide = navState.velocity * 190
    navState.target = Math.max(navState.min, Math.min(navState.max, navState.target + glide))
    navState.suppressClick = true
    setTimeout(() => { navState.suppressClick = false }, 0)
  }
  navState.velocity = 0
}
window.addEventListener('pointerup', endDrag)
window.addEventListener('pointercancel', endDrag)

navMask.addEventListener('wheel', e => {
  if (!e.deltaY) return
  e.preventDefault()
  interruptNavHint()
  const delta = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY
  navState.target = Math.max(navState.min, Math.min(navState.max, navState.target - delta * 1.15))
}, { passive: false })

backBtn.addEventListener('click', showCover)

document.addEventListener('pointerdown', e => {
  if (e.button !== undefined && e.button !== 0) return
  touchActivity()
  if (manageDlg.open) return
  const p = stagePoint(e.clientX, e.clientY)
  const ripple = document.createElement('div')
  ripple.className = 'ripple'
  ripple.style.left = p.x + 'px'
  ripple.style.top = p.y + 'px'
  rippleLayer.append(ripple)
  ripple.addEventListener('animationend', () => ripple.remove())
  setTimeout(() => ripple.remove(), 900)
})

document.addEventListener('mousemove', touchActivity)
document.addEventListener('wheel', touchActivity, { passive: true })
document.addEventListener('contextmenu', e => e.preventDefault())
document.addEventListener('keydown', e => {
  touchActivity()
  if (e.key === 'Escape' && !manageDlg.open && currentSection >= 0) showCover()
})

const PARTICLE_COUNT = 72
const particles = Array.from({ length: PARTICLE_COUNT }, () => ({
  x: Math.random() * 1920,
  y: Math.random() * 1080,
  len: 18 + Math.random() * 92,
  speed: 14 + Math.random() * 58,
  width: 0.8 + Math.random() * 2.2,
  alpha: 0.16 + Math.random() * 0.5,
  phase: Math.random() * Math.PI * 2,
  twinkle: 0.6 + Math.random() * 1.7
}))

const TITLE_SPOT_COUNT = 46
const titleSpots = Array.from({ length: TITLE_SPOT_COUNT }, () => ({
  x: 170 + Math.random() * 1580,
  y: 240 + Math.random() * 120,
  r: 2 + Math.random() * 4.5,
  vx: (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 18),
  bobAmp: 3 + Math.random() * 9,
  bobFreq: 0.0008 + Math.random() * 0.0016,
  bobPhase: Math.random() * Math.PI * 2,
  alpha: 0.4 + Math.random() * 0.5,
  twinkle: 1 + Math.random() * 2.2,
  phase: Math.random() * Math.PI * 2
}))

function drawBokeh(x, y, radius, alpha) {
  const halo = coverCtx.createRadialGradient(x, y, 0, x, y, radius)
  halo.addColorStop(0, `rgba(255, 246, 214, ${alpha * 0.78})`)
  halo.addColorStop(0.55, `rgba(255, 224, 160, ${alpha * 0.5})`)
  halo.addColorStop(0.86, `rgba(255, 208, 132, ${alpha * 0.72})`)
  halo.addColorStop(1, 'rgba(255, 190, 100, 0)')
  coverCtx.fillStyle = halo
  coverCtx.beginPath()
  coverCtx.arc(x, y, radius, 0, Math.PI * 2)
  coverCtx.fill()
}

let lastParticleTime = 0
function particleLoop(now) {
  const dt = Math.min(64, Math.max(1, now - lastParticleTime || 16))
  lastParticleTime = now
  requestAnimationFrame(particleLoop)
  if (!cover.classList.contains('show')) return

  const w = coverCanvas.width
  const h = coverCanvas.height
  coverCtx.clearRect(0, 0, w, h)
  coverCtx.globalCompositeOperation = 'lighter'

  const t = now / 1000
  for (const p of particles) {
    p.y -= p.speed * dt / 1000
    if (p.y + p.len < -10) {
      p.y = h + p.len + Math.random() * 60
      p.x = Math.random() * w
    }
    const twinkle = 0.72 + 0.28 * Math.sin(t * p.twinkle + p.phase)
    const alpha = Math.min(1, p.alpha * twinkle)
    const g = coverCtx.createLinearGradient(0, p.y, 0, p.y + p.len)
    g.addColorStop(0, 'rgba(255, 226, 160, 0)')
    g.addColorStop(0.35, `rgba(255, 218, 148, ${alpha})`)
    g.addColorStop(1, `rgba(255, 196, 110, 0)`)
    coverCtx.strokeStyle = g
    coverCtx.lineWidth = p.width
    coverCtx.lineCap = 'round'
    coverCtx.beginPath()
    coverCtx.moveTo(p.x, p.y)
    coverCtx.lineTo(p.x, p.y + p.len)
    coverCtx.stroke()
  }
  if (!coverTitle.hidden) {
    for (const sp of titleSpots) {
      sp.x += sp.vx * dt / 1000
      if (sp.x < 150) sp.x = 1740
      else if (sp.x > 1760) sp.x = 170
      const y = sp.y + Math.sin(now * sp.bobFreq + sp.bobPhase) * sp.bobAmp
      const tw = 0.6 + 0.4 * Math.sin(t * sp.twinkle + sp.phase)
      drawBokeh(sp.x, y, sp.r, sp.alpha * tw)
    }
  }
  coverCtx.globalCompositeOperation = 'source-over'
}

window.addEventListener('resize', fit)
fit()
requestAnimationFrame(tick)
requestAnimationFrame(particleLoop)

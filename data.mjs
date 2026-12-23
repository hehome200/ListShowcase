function makePerson(roster) {
  return {
    // 单人详情页：
    // - role: 角色标题（显示在照片上方居中）
    // - photo: 可选，照片路径相对 index.html，留空显示占位头像
    // - bio: 人物简介，可写字符串或字符串数组（每个元素一个段落）
    // - roster: 下方职务名单行，每行 { role: '职务', text: '姓名及说明' }（多个姓名用空格分隔，不会从人名中间断行）
    role: '职务标题（示例）',
    // photo: 'assets/photo-01.jpg',
    bio: [
      '此处为人物简介第一段占位文字：可填写姓名、生卒年月、籍贯、主要履历与任职经历，文字会自动换行并缩进两个字符，建议 150–220 字。',
      '此处为人物简介第二段占位文字：可继续填写其他经历，段落之间会自动留出间距。'
    ],
    roster: roster || [
      { role: '主任委员', text: '示例姓名' },
      { role: '副主任委员', text: '示例姓名 示例姓名 示例姓名 示例姓名' },
      { role: '秘书长', text: '示例姓名' }
    ]
  }
}

const zh = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二']

// 板块一（领导班子名单）模板：大标题下方为职位，底部居中显示任期
const itemsA = zh.map((name, i) => ({
  label: `${name}届`,
  page: {
    title: `全国工商联第${name}届执行委员会`,
    subtitle: '主任委员、副主任委员、秘书长',
    period: '1953年10月-1956年12月',
    person: makePerson()
  }
}))

const ranges = [
  ['2024年01月', '2024年06月'],
  ['2023年07月', '2023年12月'],
  ['2023年01月', '2023年06月'],
  ['2022年07月', '2022年12月'],
  ['2022年01月', '2022年06月'],
  ['2021年07月', '2021年12月'],
  ['2021年01月', '2021年06月'],
  ['2020年07月', '2020年12月'],
  ['2020年01月', '2020年06月']
]

// 板块二（历任党组班子名单）模板：大标题下方为时段 + 党组组成名单，不显示底部任期
const itemsB = ranges.map(([start, end], i) => ({
  label: `${start}—${end}`,
  lines: [start, end],
  page: {
    title: '全国工商联历任党组班子名单',
    subtitle: `${start}-${end}党组组成名单（示例）`,
    person: makePerson([
      { role: '党组书记', text: '示例姓名' },
      { role: '党组副书记', text: '示例姓名' },
      { role: '党组成员', text: '示例姓名 示例姓名 示例姓名' }
    ])
  }
}))

// ============================================================
// 名单展示模板 · 内容与素材配置
// 修改本文件即可替换标题、入口文案、导航条目、卡片内容与图片素材；
// 图片文件放在同目录 assets/ 下，路径相对 index.html 填写，例如 'assets/cover.jpg'。
// ============================================================
export default {
  appTitle: '全国工商联历届领导班子名单',

  // 封面：
  // - image 留空：使用内置红金封面（两个按钮）
  // - image 填路径：整张图片作为首页背景；若填了 title，会在顶部用带底板的新标题盖住背景图上原有的标题，并带环绕粒子特效
  //   若图片本身已含新标题/按钮，可设 hotspotsOnly: true（隐藏内置标题与按钮文字，仅保留点击热点）
  // - 两个入口点击区域用 hotspot 定位（1920x1080 坐标，单位 px），可按你的封面图微调
  cover: {
    // 首页背景图：assets/cover-bg.jpg 为旧版 Flash 封面背景（图上原有旧标题）
    image: 'assets/cover-bg.jpg',
    hotspotsOnly: false,
    // 使用背景图时在顶部显示的新标题（带底板盖住背景图上原有的旧标题），留空则不显示
    title: '全国工商联历届领导班子名单',
    entries: [
      { text: '全国工商联历届领导班子名单', hotspot: { x: 572, y: 545, w: 775, h: 120 } },
      { text: '全国工商联历任党组班子名单', hotspot: { x: 572, y: 735, w: 775, h: 120 } }
    ]
  },

  // 板块页背景图：留空使用内置米色/红金背景；填 'assets/bg.jpg' 则铺满 1920x1080 舞台
  // assets/section-bg.jpg 为旧版 Flash 内容页背景（左侧 315px 为导航预留区）
  sectionBackground: 'assets/section-bg.jpg',

  // 板块与导航条目：
  // 每个 item 显示为左侧一个导航按钮；label 为单行文字，或改用 lines: ['第一行', '第二行'] 做双行
  // 页面内容支持三种方式：
  //   1) person: { role, photo, bio, roster[] }（单人详情页版式，默认；可配 page.period 在底部居中显示任期）
  //   2) title + subtitle + cards[]（多卡片版式，cards 可带 photo 头像图）
  //   3) image: 'assets/xxx.jpg'（整页直接用一张图片）
  sections: [
    {
      id: 'a',
      navTitle: '分类一',
      items: itemsA
    },
    {
      id: 'b',
      navTitle: '分类二',
      items: itemsB
    }
  ]
}

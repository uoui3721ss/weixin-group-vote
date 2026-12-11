# 群投票小程序（group-vote）

一个用于微信群内发起投票的原生微信小程序：发起投票 → 分享到群 → 群成员投票 → 查看票数与占比。

工程使用微信小程序原生技术栈（WXML / WXSS / JavaScript），**不依赖任何 npm 包**，用微信开发者工具导入即可运行。

> **重要说明**
>
> 群投票本质是“多人共享同一份数据”。本项目默认使用**本地模式**（`config.js` 中 `USE_CLOUD = false`），数据只保存在当前设备的 `wx.Storage` 里：可以完整走通全部交互流程（创建 / 投票 / 结果 / 截止），但**不同人的手机之间数据不互通**，不能用于真实的群投票。
>
> 要在群里真正共用一个投票，必须切换到**云开发模式**：需要真实小程序 AppID、开通微信云开发环境，并部署 `cloudfunctions/vote` 云函数，详见 [切换到云开发](#切换到云开发)。游客模式（`touristappid`）只能运行本地模式。

## 功能

| 页面 | 路径 | 功能 |
|---|---|---|
| 首页 | `pages/index` | 投票列表，区分「进行中 / 已结束」，顶部「创建投票」入口，下拉刷新、空态提示、点击卡片进入详情 |
| 创建 | `pages/create` | 标题、说明、动态增删选项（2–10 个）、单选/多选（多选可设最多选几项）、是否匿名、截止时间（日期 + 时间选择器，或不限期）、提交前校验 |
| 详情 | `pages/detail` | 参数 `?id=`；未截止且未投票时可选项目并提交；已投票或已截止时展示票数、百分比与进度条；`open-type="share"` 分享到群；创建者可「结束投票」 |
| 我的 | `pages/mine` | 「我发起的」/「我参与的」两个分段列表 |

公共能力：

- 投票卡片与选项进度条封装为自定义组件（`components/vote-card`、`components/option-bar`）。
- 数据访问统一走 `services/vote-store.js`，页面不直接操作 Storage 或云函数。
- 本机投票人标识 `voterId` 由 `app.js` 懒生成并持久化，用于防止本机重复投票；云开发模式下以 `openid` 为准。

## 技术栈与依赖

| 项 | 说明 |
|---|---|
| 框架 | 微信小程序原生（WXML / WXSS / JavaScript ES6），`app.json` 中 `"style": "v2"` |
| npm 依赖 | 无。前端不需要 `npm install` |
| 云函数依赖 | 仅 `wx-server-sdk`（部署时由云开发环境安装） |
| 调试基础库 | `3.5.5` 或更高（`project.config.json` 中 `libVersion`） |
| 单元自检 | 使用本机 Node（`node --check` / `JSON.parse`），不需要额外依赖 |

## 项目结构

```text
group-vote/
├── app.js                          # App()：初始化云开发（仅云模式）、生成并保存 voterId
├── app.json                        # 页面注册、window 配置、纯文字 tabBar、lazyCodeLoading
├── app.wxss                        # 全局样式变量（主色 #07C160）与通用容器/按钮/卡片类
├── config.js                       # USE_CLOUD 开关与 CLOUD_ENV 云环境 ID
├── sitemap.json                    # 默认允许索引
├── project.config.json             # 小程序项目配置（appid=touristappid、cloudfunctionRoot）
├── project.private.config.json     # 开发者工具本地私有配置（已在 .gitignore 中忽略）
├── .gitignore
├── README.md
├── utils/
│   └── format.js                   # 时间格式化、剩余时长、百分比、投票 ID 生成
├── services/
│   ├── vote-store.js               # 门面：按 USE_CLOUD 路由到本地或云端实现
│   ├── local-store.js              # wx.Storage 实现（模式切换后页面代码无需改动）
│   └── cloud-store.js              # wx.cloud.callFunction 实现
├── components/
│   ├── vote-card/                  # 投票卡片（标题、状态、参与人数、截止时间）
│   │   ├── index.js  index.json  index.wxml  index.wxss
│   └── option-bar/                 # 选项 + 票数 + 百分比进度条，支持选中态
│       ├── index.js  index.json  index.wxml  index.wxss
├── pages/
│   ├── index/    index.js  index.json  index.wxml  index.wxss
│   ├── create/   create.js  create.json  create.wxml  create.wxss
│   ├── detail/   detail.js  detail.json  detail.wxml  detail.wxss
│   └── mine/     mine.js  mine.json  mine.wxml  mine.wxss
├── scripts/
│   ├── check-paths.js              # 静态自检：JSON / 页面 / 组件 / require 路径
│   └── local-store.test.js         # 本地数据层功能测试（wx Storage 桩，纯 Node 运行）
└── cloudfunctions/
    └── vote/
        ├── index.js                # 云函数：create / get / list / submit / close / myVotes
        ├── package.json            # 依赖 wx-server-sdk
        └── config.json             # 云函数权限配置
```

`scripts/` 只用于本地自检，不参与小程序打包（不在 `pages` 中注册，也不会被引用）。

`app.json` 中 `pages` 第一项为 `pages/index/index`（启动页），`tabBar` 只有「首页」「我的」两项且为纯文字（不依赖 png 图标资源）。

## 快速开始（本地模式）

1. 安装 **微信开发者工具**（稳定版）：<https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html>
2. 打开开发者工具 → **导入项目** → 目录选择本工程根目录 `group-vote`（即包含 `app.json` 的那一层）：
   ```
   /Users/cdlg/MyCode/wechat-miniapp/group-vote
   ```
3. AppID 选择 **「测试号 / 游客模式」**（`project.config.json` 中已写 `touristappid`），点击「导入」。
4. 编译后即可使用：首页右上角「＋ 创建投票」→ 填写 → 提交 → 自动进入详情页 → 选择选项投票 → 查看结果。
5. 想换真实 AppID 时，在 `project.config.json` 的 `appid` 字段替换（或在开发者工具「详情 → 基本信息」中修改）。

本地模式不需要 `npm install`，也不需要联网。

## 切换到云开发

真实群投票需要多人共享数据，按下面 3 步切换：

1. **准备 AppID 与云环境**
   - 在小程序后台获取真实 AppID，替换 `project.config.json` 的 `appid`（游客模式无法使用云开发）。
   - 开发者工具工具栏点击「云开发」→ 开通 → 新建环境 → 记下**环境 ID**。
2. **打开开关**
   - 编辑 `config.js`：
     ```js
     module.exports = {
       USE_CLOUD: true,          // 由 false 改为 true
       CLOUD_ENV: 'your-env-id', // 填上一步的环境 ID
     };
     ```
   - `app.js` 会在启动时调用 `wx.cloud.init({ env, traceUser: true })`。
3. **创建集合并部署云函数**
   - 云开发控制台 → 数据库 → 新建集合 `votes` 与 `records`（权限先选「所有用户不可读写」，读写全部经云函数完成）。
   - 开发者工具中右键 `cloudfunctions/vote` → **上传并部署：云端安装依赖**。
   - 重新编译小程序即可。

云函数返回结构统一为 `{ ok: true, data }` 或 `{ ok: false, error }`，前端在 `services/cloud-store.js` 中统一转成异常抛出。

> 云函数无法 `require` 小程序端的 `config.js`，`cloudfunctions/vote/index.js` 中保留了一份相同的 `LIMITS` 副本；修改业务限制时两处都要改（两处不一致时以云函数为准，因为云端校验在后）。

### 云数据库集合建议

| 集合 | 说明 | 建议索引 |
|---|---|---|
| `votes` | 投票主体，含 `options` 数组（每项带 `count`） | `createdAt` 降序；`status` |
| `records` | 投票记录，一条记录代表一次提交 | `voteId + voterId` 组合唯一 |

`records` 是票数的事实来源，`votes.options[].count` 只是为读取性能做的冗余计数，云函数在提交成功后用 `db.command.inc(1)` 同步累加。

## 数据模型

```js
// votes 集合 / 本地 gv_votes
{
  id: 'v_1712ab34',        // 本地模式生成；云模式使用 _id
  title: '周末团建去哪儿',
  desc: '可选两项，周五 18:00 截止',
  options: [
    { id: 'o_1', text: '爬山', count: 3 },
    { id: 'o_2', text: '剧本杀', count: 5 }
  ],
  multiple: true,          // 是否多选
  maxChoices: 2,           // 单选时为 1；多选时最多可选几项
  anonymous: false,        // true 时隐藏创建者昵称
  deadline: 1766000000000, // 毫秒时间戳；null 表示不限期
  creatorId: 'u_8f21',     // 本地 voterId 或云端 openid
  creatorName: '小林',
  createdAt: 1765900000000,
  status: 'open',          // 'open' | 'closed'
  voterCount: 0            // 冗余计数：参与人数（提交后按 records 重算）
}

// records 集合 / 本地 gv_records
{
  voteId: 'v_1712ab34',
  voterId: 'u_8f21',
  voterName: '小林',
  optionIds: ['o_1', 'o_2'],
  createdAt: 1765950000000
}
```

派生字段（由 `services/vote-store.js` 计算，页面直接使用）：

| 字段 | 含义 |
|---|---|
| `totalCount` | 所有选项票数之和 |
| `voterCount` | 参与人数（`records` 去重后的人数） |
| `isExpired` | `deadline` 已过或 `status === 'closed'` |
| `isClosed` | 发起人手动结束（`status === 'closed'`），用于隐藏「结束投票」按钮 |
| `isMine` | 当前用户是否为发起人（决定能否结束投票） |
| `hasVoted` | 当前 `voterId` / `openid` 是否已提交过 |
| `myOptionIds` | 当前用户已选的选项 ID 数组（未投票为 `[]`） |

`options[].count` 为该选项得票数，百分比由 `components/option-bar` 用 `toPercent(count, totalCount)` 现算，不额外落库。

## 数据访问接口约定

页面**只**调用 `services/vote-store.js`，其内部按 `USE_CLOUD` 选择 `local-store.js` 或 `cloud-store.js`。两个实现必须保持同一签名：

| 方法 | 入参 | 返回 |
|---|---|---|
| `listVotes()` | — | `Promise<Vote[]>`（按 `createdAt` 倒序） |
| `getVote(id)` | `id: string` | `Promise<Vote>`，不存在时 reject |
| `createVote(input)` | `{ title, desc, options: string[], multiple, maxChoices, anonymous, deadline }` | `Promise<Vote>` |
| `submitVote(id, optionIds, voterName)` | 选项 ID 数组、投票人昵称 | `Promise<Vote>`（返回最新结果） |
| `closeVote(id)` | `id` | `Promise<Vote>` |
| `myVotes()` | — | `Promise<{ created: Vote[], joined: Vote[] }>` |

云函数 `vote` 的 `action` 与上述方法一一对应：`create` / `get` / `list` / `submit` / `close` / `myVotes`，请求体为 `{ action, payload }`。

## 页面交互与分享

- **分享到群**：详情页调用 `onShareAppMessage`，`path` 为 `/pages/detail/detail?id=<voteId>`，`open-type="share"` 的按钮放在详情页底部与结果区。群成员点开分享卡片直接落到该投票，无需登录。
- **防止重复投票**：进入详情页先算 `hasVoted`，已投票只展示结果；提交时数据层再校验一次（云模式以 `openid` 唯一，本地模式以 `voterId` 唯一），冲突时返回“你已参与过该投票”。
- **截止与结束**：`deadline` 到期后页面按 `isExpired` 只显示结果；创建者可手动「结束投票」（`closeVote`），结束后不可再投。
- **多选上限**：选项超过 `maxChoices` 时禁止继续勾选，并给出 toast 提示。
- **列表刷新**：首页 `onShow` 与 `onPullDownRefresh` 都会重新拉取列表，返回时能看到刚创建的投票。

## 配置项

`config.js`：

| 配置 | 默认值 | 含义 |
|---|---|---|
| `USE_CLOUD` | `false` | `false` 用本地 Storage（单机演示）；`true` 走云开发共享数据 |
| `CLOUD_ENV` | `''` | 云开发环境 ID，`USE_CLOUD = true` 时必填 |

业务限制集中在 `config.js` 的 `LIMITS` 常量中，页面与数据层都引用同一份，避免两处不一致：

| 常量 | 值 | 含义 |
|---|---|---|
| `TITLE_MAX_LENGTH` | `30` | 标题最大长度 |
| `DESC_MAX_LENGTH` | `120` | 说明最大长度 |
| `OPTION_MIN` / `OPTION_MAX` | `2` / `10` | 选项数量范围 |
| `OPTION_MAX_LENGTH` | `20` | 单个选项文本最大长度 |
| `DEFAULT_MAX_CHOICES` | `2` | 多选时默认最多可选数 |

## 自检

工程不引入测试框架，用本机 Node 做静态与功能自检（不需要 `npm install`）：

```bash
cd /Users/cdlg/MyCode/wechat-miniapp/group-vote

# 1) 所有 JS 语法合法（Page()/Component() 是全局函数，--check 只校验语法）
find . -name "*.js" -not -path "./node_modules/*" -exec node --check {} \;

# 2) 结构自检：JSON 语法、页面四件套、tabBar 路径、usingComponents、require 目标
node scripts/check-paths.js

# 3) 本地数据层功能测试（用 wx Storage 桩跑通创建 / 投票 / 防重复 / 结束 / 我的）
node scripts/local-store.test.js
```

当前实测结果：`node --check` 13 个文件全部通过，`check-paths` 无问题，`local-store.test` **34 项全部通过**。

## 提交规范

提交信息使用 `type(scope): 摘要` 形式，正文写清「改了什么 / 为什么」，便于回溯：

| type | 用途 |
|---|---|
| `docs` | 文档、README 契约 |
| `chore` | 工程配置、构建与工具链 |
| `feat` | 新增功能，scope 取 `utils` / `services` / `components` / `pages` / `cloud` |
| `fix` | 缺陷修复 |
| `refactor` | 不改变行为的重构 |
| `test` | 自检脚本与测试 |

初始提交按「契约 → 配置 → 工具 → 数据层 → 组件 → 页面 → 云函数 → 自检」拆成 8 个 commit，每个 commit 只承载一个关注点，便于单独 review 与回滚。

## 常见问题

### 提示「未找到页面」或编译报错

`app.json` 的 `pages` 与 `tabBar.list[].pagePath` 必须是**不带扩展名**的路径，且对应 `.js/.json/.wxml/.wxss` 四个文件都存在。跑一次 `node scripts/check-paths.js` 即可定位。

### 云开发模式下所有请求都失败

按顺序检查：① `project.config.json` 的 `appid` 是否已换成真实 AppID（游客模式不支持云开发）；② `config.js` 的 `USE_CLOUD` 是否为 `true`、`CLOUD_ENV` 是否填了环境 ID；③ `cloudfunctions/vote` 是否已「上传并部署」；④ 云数据库是否已创建 `votes`、`records` 集合。

### 换手机后数据全没了

本地模式的数据只在当前设备 Storage 里，属预期行为。要跨设备共享请切换云开发模式。

### tabBar 没有图标

第一版使用纯文字 tabBar（不传 `iconPath`），避免依赖 png 资源。需要图标时把图片放到 `images/` 目录，并在 `app.json` 的 `tabBar.list` 中补 `iconPath` / `selectedIconPath`。

### 为什么不用 `wx.getUserProfile`

该接口已不再返回头像昵称。工程里昵称统一用 `input type="nickname"` 收集（可选填），不依赖任何用户信息授权弹窗。

## 已知限制与后续迭代

1. **本地模式不能多人共享**，仅用于跑通交互与演示；真实使用必须切云开发。
2. **无登录体系**：不区分微信用户身份，云端以 `openid` 作为投票人标识，不支持跨小程序的账号体系。
3. **列表无分页**：本地与云端都是一次性全量拉取，投票数量很大时需要加分页与虚拟列表。
4. **无实时推送**：结果靠 `onShow` / 手动刷新更新，没有使用云开发 `watch` 或订阅消息。
5. **无图片/多题型**：只支持文字选项的单选题式投票，没有图片选项、评分题、报名接龙等题型。
6. **云函数未做频率限制**：只在业务层做重复投票与截止校验，没有接口级限流与风控。
7. **未适配深色模式**：样式使用固定色值，`darkmode` 未开启。

建议在真实群投票上线前，先在本机用开发者工具跑通本地模式，再切云开发用两台设备互测分享与投票链路。



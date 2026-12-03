# hongxue-travel-platform
鸿雪旅行集平台：旅行集管理、自己编辑、自动生成游记页

“鸿雪旅行集”是一个旅行日记平台：一个“集”就是一次旅行（如“云南之行”），
启动页可以选集、新添集、删除集；在集里可以自己写篇目、传照片、改内容；
点“生成游记”就按成品游记页的样子自动生成一页（按天左右滑、长文默认收起、
每篇带小地图、顶部路线与计数自动算）。

## 现状

- 首个集：云南之行，2026-08-06 至 2026-08-12，共 7 天、17 篇、17 个地点、79 张照片。
- 风格：白色底、液态玻璃、朱红主色、宋体大标题（沿用“鸿雪·云南之行”成品页）。
- 照片上传后自动读 EXIF（拍摄时间、GPS、海拔），按时间和地点自动分组；
  地图打点前先把 WGS84 转成高德 GCJ02。
- 文案生成只给草稿，落在正文框里由用户改，生成不会直接定稿。

## 目录

- `client/`：React 前端（启动页集列表、集内编辑器、游记页预览与生成）。
- `server/`：服务端动作（集/篇目/照片的增删改、EXIF 分组、生成游记页快照）
  与数据模型（`server/src/schema.ts`）、种子数据（`server/src/seed-data.ts`，
  云南之行 17 篇的标题、时间、地点、正文、坐标与照片数）。
- `drizzle/`：数据库迁移（集、篇目、照片、生成快照）。
- `space.json`：Muse TS Space 的运行配置。

## 运行

这是一个 Muse TS Space（TypeScript + React + Bun + Drizzle），需要 Muse 的
space 运行时才能完整跑起来，本地 `bun install && bun run build` 只做类型
检查与打包。`package.json` 里 `@hatch/space-sdk` 指向 Muse 运行时自带的
SDK（`file:/opt/hatch/skills/spaces/ts-runtime/dist/space-sdk.tgz`）。

## 没进库的东西

- 用户数据（集、篇目、上传的照片）存在服务端的数据库里，不进库。
- `client/src/assets/yunnan-cover.jpg`（云南之行集的封面图，用户自己的照片，
  二进制文件）本次没有随快照推上来，部署时把它放回该路径即可。
- 构建产物（`dist/`、`node_modules/`、`.bun-cache/`）、本地数据库 `app.db`
  与审计记录都不进库，见 `.gitignore`。

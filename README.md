# 冠层工坊 CanopyForge

冠层工坊是一个独立的开源浏览器应用，用于**单株树木的逐年程序化生长**和**层级风力模拟**。界面默认简体中文，可切换英文。

它根据公开的树木生长思路自行实现：芽的逐年伸长与分枝、光照竞争与遮荫、向光性等转向、重力弯曲，以及管道模型增粗。它不是任何现有商业或未公开软件的源码移植。

## 功能

- 由种子决定的逐年生长，结果可复现
- 树种预设：悬铃木、橡树、松树、桦树、柳树
- 生长回放：先显示骨架并按年推进，完成后长出叶片
- 修改参数后自动重新生长
- 细节面板：搜索、分组参数，所有暴露控件都会影响模拟或叶片形态
- 实时风力：枝条顺风弯曲并摆动，子枝继承父枝运动，叶片颤动且保持附着
- 底部风速时间轴：播放/暂停、循环、拖动播放头、添加/删除/拖动阵风，显示峰值与时长
- 视口：影棚与户外环境、地面网格、阴影、高度标尺与人体比例、统计信息、骨架/叶片切换
- 轨道旋转、平移、缩放，`F` 框显树木
- 保存/载入 `.canopy` 设置文件，导出 GLB

## 运行

需要 Node.js 20 或更高版本。

```bash
npm install
npm run dev
```

浏览器打开提示的本地地址。生产构建：

```bash
npm run build
npm run preview
```

生长核心与界面分离，位于 `src/core/`，可单独复用。`npm test` 会检查生长的确定性，以及分枝角度对冠幅的影响。

## 文件格式

`.canopy` 是 JSON 文档，包含格式名 `canopyforge`、版本号、生长参数、风力曲线和视图选项。

## 操作

- 拖拽视口：旋转
- 中键拖拽：平移
- 滚轮：缩放
- `F`：框显树木
- 空格：播放/暂停风力
- 时间轴：点击选择阵风，拖动改变时刻与峰值，滚轮改变时长，`Delete` 删除

## 许可

MIT。第三方许可见 `THIRD_PARTY_NOTICES.md`。树皮、叶片和地面纹理均为程序生成。

## English

CanopyForge is an MIT-licensed browser app for year-by-year procedural tree growth and hierarchical wind. The growth core lives in `src/core/` and does not depend on the UI. Settings are saved as `.canopy` files; trees can be exported as GLB.

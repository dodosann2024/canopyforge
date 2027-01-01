# 树种与参数

![树种预设](../../../docs/preview/species.jpg)

```js
const cherry = createTree({ species: "cherry", seed: 4, age: 20 });
```

| `species` | 树种 | 说明 |
| --- | --- | --- |
| `"sycamore"` | 悬铃木 | 默认树种。树冠宽阔，大枝清晰。 |
| `"oak"` | 橡树 | 树干粗壮，树冠宽圆。 |
| `"birch"`、`"willow"` | 桦树、柳树 | 树冠较宽。想要修长或垂枝的经典树形，请用 `silverBirch` 和 `weepingWillow`。 |
| `"pine"` | 松树 | 圆锥形树冠，树干下部光秃，针叶较长。常绿。 |
| `"cherry"` | 樱花树 | 四月先开粉色花，后长叶。 |
| `"maple"` | 枫树 | 树冠浓密，十月呈浓烈的橙色和红色。 |
| `"silverBirch"` | 白桦 | 白色树皮，秋季变黄。 |
| `"weepingWillow"` | 垂柳 | 枝条几乎垂到地面。 |
| `"spruce"` | 云杉 | 圆锥形树冠直达地面，常绿。 |
| `"palm"` | 棕榈 | 单根光秃树干，顶端长着羽状大叶，常绿。 |
| `"shrub"` | 灌木 | 松散的灌丛，枝条带红色，高约 2 米。 |
| `"boxwood"` | 黄杨 | 浓密的灌丛，高约 1 米，常绿。 |
| `"grandSakura"` | 巨型樱花树 | 雄伟的古樱，高约 18 米，冠幅约 36 米。深色长枝低低地伸向四方，上方是匀称的花穹。 |
| `"ancientSakura"` | 不对称古樱 | 刻意不对称的古樱：−x 一侧是高而圆的花冠，+x 一侧是贴近地面、远远伸出的花枝。 |
| `"worldTree"` | 世界树 | 高约 44 米，冠幅约 90 米，有沟壑纵横的树干、板状根、藤蔓和气生根。常绿。 |

`SPECIES_IDS` 包含所有名称，可用于制作菜单等。

## 三种巨树

`grandSakura`、`ancientSakura` 和 `worldTree` 比其他树种大得多，因此要把相机放得更远，并加大可视距离：

```js
const tree = createTree({ species: "worldTree", quality: "medium" });
camera.far = 600;
camera.position.set(50, 8, 125);
camera.lookAt(0, tree.result.height * 0.45, 0);
```

- 两种樱花树在 `setYear(0.28)` 时盛开，随后两周花瓣飘落；夏季为绿色，秋季为橙色，冬季露出深色的大枝。
- 世界树的藤蔓像钟摆一样摆动。碰撞体和 `push` 也能推动它们；导出带动画的 GLB 时，最长的几根藤蔓有自己的骨骼，名为 `Vine1`、`Vine2` 等。
- `ancientSakura` 从 +z 方向看最美，那正是参考照片的拍摄方向。可以用 `tree.object.rotation.y` 转动它。无论种子是多少，树冠总是偏向同一侧。
- 它们的三角形数量是其他树的数倍：世界树在 `mobile` 级别约 50 万，在 `medium` 级别约 170 万。一个场景中放一两棵即可；需要更多时请用 [`createForest`](./forests)，它会按冠幅拉开间距。

## 塑造一棵树

所有生长参数都可以传给 `createTree`，省略的部分取自预设。树冠是争夺光照的结果，因此参数改变的是生长方式，而不是外形轮廓。

| 想要的效果 | 调整 |
| --- | --- |
| 同一树种的另一棵树 | `seed` |
| 更年轻或更老的树 | `age` |
| 同样树龄但更大的树 | `growLength` |
| 枝条更直立或更开展 | `addAngle`、`addUp`、`turnUp` |
| 更笔直的主干 | 提高 `favorEnd`，降低 `addFork` |
| 分离的叶团，中间有空隙 | 提高 `favorBright` |
| 更稀疏的内部树冠 | 提高 `shadeArea` |
| 弯曲的枝条 | `turnRandom` |
| 下垂的大枝 | `bendMass` |
| 更粗的树干 | 提高 `thickenJoin` 或 `thickenDeadwood` |

```js
const windswept = createTree({ species: "oak", age: 45, turnRandom: 14, bendMass: 0.9 });
```

合理的取值范围见 `PARAM_LIMITS`，全部参数见 [API 参考](../api/species#TreeParams)。

云杉、棕榈、三种巨树等部分树种有自己的生长规则，会忽略部分参数。`paramApplies(species, key)` 可以查询哪些参数有效。有三个参数在当前引擎中完全不起作用，仅为兼容已保存的文件而保留：`leafForm`、`detail` 和 `favorRising`。

## 使用自己的树皮

```js
const tree = createTree({
  bark: { map: barkColour, normalMap: barkNormal },
});
```

纹理仍由你管理：`tree.dispose()` 不会释放它们。

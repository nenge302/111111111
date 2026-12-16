# 第三方组件与参考来源

本文件记录当前手势互动使用的组件、模型与视觉参考。分发源码时保留各组件文件中的版权和许可声明，以及 `vendor/LICENSE`。

| 组件 | 项目内位置 | 官方来源 |
| --- | --- | --- |
| MediaPipe Tasks Vision 运行库与 WASM | `vendor/vision_bundle.mjs`、`vendor/wasm/` | https://github.com/google-ai-edge/mediapipe |
| MediaPipe Hand Landmarker 模型 | `vendor/hand_landmarker.task` | https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker |
| TensorFlow.js 与 WASM 后端 | `vendor/hand-cpu/` 中的运行库及 WASM | https://github.com/tensorflow/tfjs |
| TensorFlow.js hand-pose-detection 与模型 | `vendor/hand-cpu/hand-pose-detection.min.js`、`detector/`、`landmark/` | https://github.com/tensorflow/tfjs-models/tree/master/hand-pose-detection |

上述项目的许可信息请结合随文件保留的声明、`vendor/LICENSE` 和官方仓库查看。此处列出依赖来源，源码中的授权声明继续适用。

摄像头接入参考 MDN getUserMedia 文档。

https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia

视觉参考为用户提供的小红书视频《Demo｜我 vibe coding 做了一个圣诞树》。参考视频后半段的银白树、白粉灯带、礼物开盒和烟花表现。

https://xhslink.com/o/43mWqus6Zza

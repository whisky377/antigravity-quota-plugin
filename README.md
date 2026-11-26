# 反重力额度插件

给 Windows 上的 Antigravity 桌面客户端加一个额度按钮。左下角「设置」上方的彩色图标外圈显示 **当前 5 小时剩余额度**。悬停可查看百分比。

点击图标可打开面板，查看 Gemini 和 Claude／GPT 的 **5 小时、每周** 两档额度。淡蓝圆环表示 5 小时，淡紫圆环表示每周。服务返回重置时间时，时间按电脑本地时区显示。

## 安装

适用版本为 **Antigravity Desktop 2.35.2（Windows）**，安装脚本需要 Node.js 22 或更新版本。先打开客户端完成登录，然后保存工作并完整退出。

在本仓库目录运行：

~~~
node install.cjs install
~~~

如果不是默认安装位置，指定程序路径：

~~~
node install.cjs install --app "D:\Apps\Antigravity\Antigravity.exe"
~~~

用原来的入口重新打开 Antigravity，点击左下角的 Gemini 图标。客户端连接本机语言服务后，额度会每约一分钟同步一次。未同步时，入口会显示等待状态。

## 查看状态和卸载

~~~
node install.cjs status
node install.cjs uninstall
~~~

卸载前完整退出客户端。安装器会备份其原始 app.asar，只在当前文件仍与安装记录匹配时还原。客户端更新后，先卸载旧版插件，再使用适配新版本的安装包。

## 数据来源

插件只用 Antigravity 给本地扩展提供的本机连接参数读取额度。后台进程把百分比和重置时间写入本机缓存，界面组件从缓存读取数据。百分比表示账户剩余用量。项目与 Google 无关。

[第三方素材说明](THIRD_PARTY_NOTICES.md)

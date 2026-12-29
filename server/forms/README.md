# 智库私密反馈与调查问卷

问题反馈和调查问卷各有独立入口。页面不读取酒馆信息。仅在点提交时发送手填字段与随机提交编号。数据库另存类型与收件时间，重复请求按编号去重。没有公开读取、导出或管理接口。

## 本地预览

使用已有 Python 3，从仓库根目录运行以下命令。数据库放在仓库和网站目录之外，限制为管理员及服务账号可访问。不要将答卷、备份或导出文件加入仓库。

```powershell
python -X utf8 server/forms/inbox.py --db "$HOME/zhiku-inbox/private.sqlite"
```

打开 [问题反馈](http://127.0.0.1:43148/zhiku/forms/feedback) 或 [调查问卷](http://127.0.0.1:43148/zhiku/forms/survey)。关闭终端服务后，本机预览地址不再可用。

## 管理员导出

在收件服务器上以具有数据库读取权限的账号运行。输出为 JSON Lines，每行一份答卷。可把 `survey` 换成 `feedback` 或 `all`。

```powershell
python -X utf8 server/forms/inbox.py --db "$HOME/zhiku-inbox/private.sqlite" --export survey
```

## 部署边界

服务只监听回环地址。对外服务应经独立 HTTPS 反向代理，原样转发 `/zhiku/forms/`，设置 `--origin` 为浏览器使用的完整 HTTPS 来源（含非默认端口，不带路径）。按来源限制请求频率，限制请求体为 16 KiB，禁止记录提交正文、缓存及目录浏览。每日最多收 2000 份。仅允许管理员和专用服务账号访问数据库。应用不保存访客地址，反向代理日志按服务端设置处理。

正式入口为 https://soundbox.192-255-236-219.sslip.io:8443/zhiku/forms/feedback 和 https://soundbox.192-255-236-219.sslip.io:8443/zhiku/forms/survey 。离线测试使用临时数据库和本地随机端口。

服务文件放在 /opt/zhiku-forms，systemd 使用独立动态用户。limit.conf 在 Nginx 的 http 块加载，location.conf 仅由智库对应的 HTTPS 虚拟主机引入。数据库放在受限状态目录。管理员通过 SSH 在服务器上运行下列命令，导出问卷。将 survey 换成 feedback 可导出问题反馈。

    python3 /opt/zhiku-forms/inbox.py --db /var/lib/zhiku-forms/private.sqlite --export survey

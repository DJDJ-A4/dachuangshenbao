# 云端部署指南

## 先说明

这个项目不是纯静态网页，**不能只上传 `index.html` 到 Vercel / GitHub Pages / 普通静态空间**。组队、登录、申请和数据库都需要常驻的 Python 服务。

可以部署到：

1. **Render（最简单，有持久磁盘方案）**
2. **Railway（Docker 部署方便）**
3. **云服务器 / 学校服务器（推荐正式校级使用）**

---

## 方案一：Render

1. 把项目推送到 GitHub 仓库。
2. 打开 Render → New → Blueprint。
3. 选择这个仓库，Render 会读取 `render.yaml`。
4. `render.yaml` 已经配置：
   - Docker 构建
   - `HOST=0.0.0.0`
   - `COOKIE_SECURE=1`
   - 持久磁盘挂载到 `/app/data`
   - 健康检查 `/api/health`
5. 部署完成后，Render 会给一个 `https://xxx.onrender.com` 地址。

注意：Render 的持久磁盘需要付费实例。如果使用免费实例，SQLite 数据可能在重新部署后丢失，只适合临时演示。

---

## 方案二：Railway

1. 把项目推送到 GitHub。
2. Railway → New Project → Deploy from GitHub Repo。
3. Railway 会使用 `Dockerfile` 构建。
4. 在 Variables 中设置：

```text
HOST=0.0.0.0
COOKIE_SECURE=1
```

5. 在 Volumes 中添加一个卷，挂载到：

```text
/app/data
```

6. 在 Networking 中生成公开域名。

Railway 会自动注入 `PORT`；服务检测到 `PORT` 时会默认绑定 `0.0.0.0`。仍建议设置 `COOKIE_SECURE=1`，并挂载 Volume。

---

## 方案三：云服务器 / 学校服务器（推荐）

以 Ubuntu 云服务器为例：

```bash
# 1. 安装 Docker
sudo apt update
sudo apt install -y docker.io docker-compose-v2 unzip

# 2. 上传并解压项目
unzip 西安理工大学大创申报交流平台-完整源码.zip -d /opt/xaut-dachuang
cd /opt/xaut-dachuang

# 3. 启动
sudo docker compose up -d
```

浏览器访问：

```text
http://服务器公网IP:8000
```

如果要用域名和 HTTPS，在前面加 Nginx / Caddy，参考 `nginx.conf.example`。

正式环境建议设置：

```text
HOST=0.0.0.0
COOKIE_SECURE=1
```

并将 `data/` 目录挂载到持久磁盘、定期备份。

---

## 数据持久化

当前数据库在：

```text
/app/data/xaut.db
```

云端必须让这个路径落在持久卷上，否则重新部署会丢失账号和组队数据。

- Render：配置 Disk，挂载 `/app/data`
- Railway：配置 Volume，挂载 `/app/data`
- 云服务器：`docker-compose.yml` 已把 `./data` 挂载到 `/app/data`

---

## 安全与校级上线

在公开互联网运行前，至少需要：

- 学校授权使用校徽、校名和“官方站点”身份
- 学校官方域名 + HTTPS
- 接入统一身份认证，停用自建密码
- 管理员后台、内容审核、举报与封禁
- 登录限流、邮件验证、CSRF 防护、审计日志
- 隐私政策与数据删除机制
- PostgreSQL / Redis / 备份 / 监控 / 压力测试

当前版本适合作为**校级试点和多用户演示**，不建议未经授权直接作为学校官网对外发布。

# 部署、域名、HTTPS、备份与恢复

本项目需要 Next.js Node.js 运行环境和 PostgreSQL 才能完成真实分组、写入、后台统计与导出。GitHub Pages 只能托管 `demo/` 静态界面演示，不能替代本研究版本。

## 本地生产模式

在 Windows PowerShell 中可先验证生产构建：

```powershell
pnpm install --frozen-lockfile
pnpm db:start
$env:DATABASE_URL = "postgres://postgres:postgres@127.0.0.1:55432/d_demo"
$env:APP_SECRET = "replace-with-at-least-32-random-bytes"
$env:ADMIN_USERNAME = "admin"
$env:ADMIN_PASSWORD = "replace-with-a-strong-local-password"
$env:COLLECTION_PHASE = "formal"
$env:ALLOW_GROUP_PREVIEW = "false"
pnpm db:migrate
pnpm build
pnpm start
```

默认访问 `http://localhost:3000`。本地开发若需要固定组预览，设置 `ALLOW_GROUP_PREVIEW=true` 并登录管理员后使用 `/api/admin/preview`；正式生产必须保持关闭。

## Docker Compose 部署

仓库优先提供带持久卷的 `docker-compose.yml`：

- `db` 使用 `postgres:16-alpine`，数据保存在命名卷 `study_pgdata`，容器重启或升级不会自动清空卷。
- `app` 使用 `Dockerfile` 多阶段构建，启动命令先执行 `node scripts/migrate.mjs` 再执行 `pnpm start`。
- 应用端口通过 `APP_PORT` 映射到宿主机；容器内固定监听 `3000`。
- 生产管理员密码、`APP_SECRET` 与数据库密码只通过 `.env` 注入，不发送到浏览器。

Linux 服务器步骤：

```bash
git clone <你的仓库地址> agent-bis
cd agent-bis
cp .env.example .env
nano .env
docker compose up -d --build
docker compose ps
curl -I http://127.0.0.1:3000/start
```

Windows PowerShell 可用 `Copy-Item .env.example .env` 代替 `cp`；其余 Compose 命令相同。至少修改以下变量后再启动：

```dotenv
DATABASE_URL=postgres://study_app:use-a-strong-password@db:5432/study_data
POSTGRES_USER=study_app
POSTGRES_PASSWORD=use-a-strong-password
POSTGRES_DB=study_data
APP_PORT=3000
APP_SECRET=use-openssl-rand-hex-32
ADMIN_USERNAME=admin
ADMIN_PASSWORD=use-a-strong-admin-password
COLLECTION_PHASE=formal
ALLOW_GROUP_PREVIEW=false
PUBLIC_SITE_URL=https://study.example.com
```

`DATABASE_URL` 中的密码若包含 `@`、`:`、`/`、`#` 等字符，应先做 URL 编码；`POSTGRES_PASSWORD` 保持原文供数据库初始化。不要在公开仓库提交 `.env`、备份文件或数据库卷目录。部署后应立即验证：`/formal` 可打开同意页，`/demo` 只做模拟提交，`/test` 的测试数据与正式数据分开导出，未登录访问 `/admin` 会跳转到 `/admin/login`。

## 域名与 HTTPS

在云服务器安全组或防火墙中放行 TCP 80 和 443；若保留 `APP_PORT=3000`，不需要对公网放行 3000。先把域名 A/AAAA 记录解析到服务器，再配置 Nginx 反向代理和证书。例如：

```nginx
server {
    listen 80;
    server_name study.example.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    http2 on;
    server_name study.example.com;

    ssl_certificate     /etc/letsencrypt/live/study.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/study.example.com/privkey.pem;

    client_max_body_size 1m;
    access_log /var/log/nginx/study.access.log combined;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

首次签发证书可使用 Certbot：

```bash
sudo certbot --nginx -d study.example.com
sudo nginx -t && sudo systemctl reload nginx
```

应用的提交接口会读取请求体进行校验，但不会把答案、会话 Cookie 或请求体写入应用日志；Nginx 示例使用标准 `combined` 日志，不记录请求体或 Cookie，但仍可能按基础设施规则记录来源 IP、路径与状态码。不要自定义日志去记录 `$request_body` 或 `$http_cookie`。研究导出不读取或写入 IP；项目不能宣称能控制云厂商、CDN 或操作系统的全部基础设施日志，正式收集前应按学校/伦理要求设置日志保留期限和访问权限。

## GitHub Pages 静态演示版

静态版位于 `demo/`，不写数据库，不含后台和导出。发布方式：

1. 把包含 `demo/` 与 `.github/workflows/pages-demo.yml` 的代码推到 GitHub 仓库。
2. 进入仓库 Settings → Pages，将 Source 设为 **GitHub Actions**。
3. 等待 `Deploy static interface demo` 工作流完成，或手动触发该工作流。
4. 页面地址通常为 `https://<用户名>.github.io/Agent_Bis/`。

当前仓库为 `Nefeli-cloud510/Agent_Bis` 时即 `https://nefeli-cloud510.github.io/Agent_Bis/`（以 GitHub Actions 实际部署输出为准）。`demo/README.md` 明确标注“仅界面演示，提交与后台不可用”。

## 数据库备份

备份应覆盖 `study_pgdata` 卷中的 `participant_sessions`、`submissions`、`group_assignment_slots`、版本与管理员表。备份文件即使不含姓名，也包含匿名研究数据和密码哈希，应按敏感研究资料管理：限制访问权限、加密存储、异地保留并定期校验恢复。

Linux/Git Bash 可使用仓库脚本：

```bash
cd agent-bis
chmod +x scripts/backup-docker.sh scripts/restore-docker.sh
./scripts/backup-docker.sh
# 输出：backups/study_YYYYMMDD_HHMMSS.sql.gz
```

脚本实际执行 `docker compose exec -T db pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" | gzip`。备份前确认 `.env` 中的 `POSTGRES_USER` 与 `POSTGRES_DB` 和运行中的容器一致。

Windows PowerShell 或希望使用 PostgreSQL custom format 时，可在容器内生成 dump 再复制出来：

```powershell
New-Item -ItemType Directory -Force backups | Out-Null
docker compose exec db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f /tmp/study.dump'
docker compose cp db:/tmp/study.dump "backups/study_$(Get-Date -Format yyyyMMdd_HHmmss).dump"
docker compose exec db rm -f /tmp/study.dump
```

备份频率应至少覆盖每批实验结束、材料版本切换和重要分析节点；正式收集期间建议每日自动备份并保留多份无单点故障的副本。

## 数据库恢复

恢复会覆盖现有数据库内容，务必先停止写入或安排维护窗口，并对当前数据库再做一次备份。使用 SQL/gzip 脚本时：

```bash
docker compose stop app
./scripts/restore-docker.sh backups/study_YYYYMMDD_HHMMSS.sql.gz
docker compose start app
docker compose logs --tail=100 app
```

使用 custom-format dump 时：

```powershell
docker compose stop app
docker compose cp backups/study_YYYYMMDD_HHMMSS.dump db:/tmp/restore.dump
docker compose exec db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists /tmp/restore.dump'
docker compose exec db rm -f /tmp/restore.dump
docker compose start app
```

恢复后至少检查：

```bash
docker compose exec -T db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT mode, material_version, count(*) FROM submissions GROUP BY mode, material_version ORDER BY mode, material_version;"
docker compose restart app
docker compose ps
```

重启 `app` 或整个 Compose 服务后，已提交记录仍应存在；随后登录 `/admin` 检查统计与 CSV 导出。不要通过 `docker compose down -v` 做普通重启，因为 `-v` 会删除命名数据卷。

## 上线前检查与当前未完成资源

没有实际云服务器账号、域名解析权限和 TLS 证书时，本项目只完成本地与容器部署配置，尚未生成真实公网地址。正式上线前仍需由研究者/管理员提供并完成：

1. 云服务器与 Docker、开放安全组 80/443 端口；
2. 一个指向服务器的域名和 DNS 解析；
3. HTTPS 证书（如 Certbot/Let's Encrypt 或云证书）；
4. 正式强密码、`APP_SECRET`、备份目录和访问权限；
5. 设置 `COLLECTION_PHASE=formal`、`ALLOW_GROUP_PREVIEW=false` 后从正式链接走一次全流程并核对导出；
6. 用真实手机微信内置浏览器完成一轮走查（桌面 Chrome 模拟不能替代该验收）。

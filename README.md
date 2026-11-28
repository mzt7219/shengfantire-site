# 盛凡轮胎公开网站

这是盛凡轮胎的公开产品目录网站，用于展示轮胎型号、公开规格、品牌信息、联系方式和询盘入口。

## 网站内容

- 33 款玲珑乘用车、SUV 与轻型商用轮胎型号
- 511 个公开规格
- 按车型、型号和尺寸筛选
- 中文、英文、俄文界面
- 联系方式：`sales@shengfantire.com`
- WhatsApp：`+86 139 7225 2480`
- 不展示价格和库存

## 发布方式

网站通过 GitHub Pages 发布：

1. 推送到 `main` 分支
2. GitHub Actions 构建并部署当前静态站点
3. 自定义域名：`shengfantire.com`

## 表单说明

GitHub Pages 是静态托管，不提供服务器端表单接口。联系表单会调用访客的邮件客户端，把询盘内容发送到 `sales@shengfantire.com`。也可直接使用 WhatsApp 联系。

## 本地验证

```text
python -m http.server 4173
```

访问 `http://127.0.0.1:4173/`。

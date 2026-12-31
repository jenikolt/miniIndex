# miniIndex

Каталог миниатюр miniWorlds с анимированным фоном. Нажмите на снимок или название, чтобы открыть игру на GitHub Pages в новой вкладке.

- [Mini Worlds на pocketoria.art](https://pocketoria.art/)
- [Прежний адрес по IP](http://5.42.111.136/miniWorlds/)
- [Зеркало на GitHub Pages](https://jenikolt.github.io/miniIndex/)

## Как добавить игру

Сохраните кадр игры без меню в `thumbs/ИмяПроекта.webp` (480 × 240, как в адресе игры, с учётом регистра). Скопируйте карточку в начало списка в `index.html`, замените адрес, путь к обложке и название. У изображения оставьте пустой `alt`: название уже есть в ссылке.

## Публикация

После push в `main` GitHub Actions публикует `index.html`, `background.js`, `favicon.ico` и `thumbs/` на Pages и параллельно обновляет ветку `vps`. Вручную пушить в `vps` не нужно. Чтобы повторить публикацию, запустите «Публикация miniIndex» из `main` в Actions.

На VPS таймер `miniindex.timer` раз в минуту проверяет ветку `vps` по HTTPS. Служба `miniindex.service` переключает каталог Nginx только после получения страницы, значка, фона и обложек. При сбое остаётся предыдущая версия. Ключи сервера в GitHub не нужны.

Для диагностики на VPS: `journalctl -u miniindex.service -n 20`. Чтобы забрать опубликованную версию сразу: `systemctl start miniindex.service`. Изменения конфигурации из `deploy/` на сервер автоматически не устанавливаются.

HTTP и `www.pocketoria.art` перенаправляют на `https://pocketoria.art/`. Сертификат Let's Encrypt для обоих имён продлевает `certbot.timer`. Проверка продления: `certbot renew --cert-name pocketoria.art --dry-run --run-deploy-hooks`. Для проверки домена нужен открытый порт 80 и доступ к `/.well-known/acme-challenge/` из `/var/www/letsencrypt`. После продления Certbot проверяет конфигурацию Nginx и применяет её без остановки сайта.

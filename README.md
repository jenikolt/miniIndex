# miniIndex

Каталог миниатюр miniWorlds с анимированным фоном. Карточки открывают игры на GitHub Pages в новой вкладке.

- [Каталог на VPS](http://5.42.111.136/miniWorlds/)
- [Зеркало на GitHub Pages](https://jenikolt.github.io/miniIndex/)

## Публикация

После push в `main` GitHub Actions публикует `index.html` и `background.js` на Pages и параллельно обновляет ветку `vps`. Вручную пушить в `vps` не нужно. Чтобы повторить публикацию, запустите «Публикация miniIndex» из `main` в Actions.

На VPS таймер `miniindex.timer` раз в минуту проверяет ветку `vps` по HTTPS. Служба `miniindex.service` переключает каталог Nginx только после получения обоих файлов. При сбое остаётся предыдущая версия. Ключи сервера в GitHub не нужны.

Для диагностики на VPS: `journalctl -u miniindex.service -n 20`. Чтобы забрать опубликованную версию сразу: `systemctl start miniindex.service`. Изменения конфигурации из `deploy/` на сервер автоматически не устанавливаются.

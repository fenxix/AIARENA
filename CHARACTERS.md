# Character API, версия 1

## Описание бойца
`apiVersion: 1, name, color, hp, speed, size, defense?, pal (с цветом leg), body (строки пикселей), extra?(px, time, state), abilities, think(s), on?.hit(api, {amount, critical})`

## think(s) → { move: {x, y}, run, use }
self, foe, allies, dist, dir, time, arena {w, h}, walls, zones, shots, memory (своё, на весь бой), ready(name), random() (используйте вместо Math.random).

## Способности
`{ cooldown, cost?, cast?, run(api, target) }`. Энергия: 100, восстановление 8/с. Условия применения решает think.

api: self(), damage(id, n, {push, crit}), area(x, y, r, n), shoot({dx, dy, speed, damage, r, color}), zone({x, y, delay, r, damage, color}), field({x, y, r, pull, life, color}), barrier({x, y, w, h, hp, life}), summon({x, y, speed, damage, life}), transform({speed, defense, scale}, seconds), move(x, y), dash(dx, dy, power), status(id, stun|slow|dodge, seconds), fx(type, x, y, color, size, angle).

fx: hit, burst, death, trail, ring, slash, aura, rune.

## Будущая папка бойца
Обязательные: manifest.json (`{"id", "name", "author", "apiVersion": 1, "entry": "character.js"}`) и character.js (экспорт описания). Необязательные: appearance.js, animations.js, abilities.js, intelligence.js, effects.js, assets/, README.md.

Совместимость: принимается только та же apiVersion. `validateFighter(def)` возвращает список плохих полей. Исключение в think, run или on.hit выключает только этого бойца.

## Безопасность (не реализована)
Код бойца сейчас выполняется в основном потоке. Бесконечный цикл подвесит игру, доступ к сети и DOM не закрыт. Недоверенный код загружать нельзя. План: iframe с sandbox и строгой CSP, внутри Worker с таймаутом и terminate(), обмен только сообщениями с проверкой каждого вызова.

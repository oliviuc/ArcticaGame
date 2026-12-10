import type { Messages } from "./en";

/** Russian text. Same keys as `en`; informal "ты", as is usual in casual games. */
export const ru: Messages = {
    hud: {
        level: "Уровень {{level}}",
        max: "МАКС",
        openMenu: "Открыть меню",
        closeMenu: "Закрыть меню",
    },
    tutorial: {
        catch_fish: "Встань на мостки, чтобы ловить рыбу",
        sell_fish: "Отнеси рыбу в лавку и продай",
        collect_cash: "Пройди по деньгам, чтобы собрать их",
        hire_fisherman: "Найми рыбака",
        hire_salesperson: "Найми продавца",
    },
    workers: {
        fisherman: "Рыбак",
        salesperson: "Продавец",
    },
    booth: "Рыбная лавка",
    world: {
        store: "Сложить",
        take: "Взять",
        full: "ПОЛНО",
        storageFull: "Склад полон",
        noFish: "Нет рыбы",
    },
    levelComplete: {
        title: "Рыбный бизнес открыт!",
        subtitle: "Уровень {{level}} пройден. Так держать!",
    },
    menu: {
        title: "Меню",
        paused: "Пауза",
        sound: "Звук",
        soundOn: "Вкл",
        soundOff: "Выкл",
        language: "Язык",
        restart: "Начать заново",
        restartQuestion: "Начать сначала?",
        restartWarning: "Весь прогресс будет потерян.",
        cancel: "Отмена",
        confirmRestart: "Заново",
        resume: "Продолжить",
    },
    contextLost:
        "Графика прервалась. Скоро она вернётся, а если нет — перезагрузи страницу. Прогресс сохранён.",
};

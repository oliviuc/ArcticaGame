import type { Messages } from "./en";

/** Russian text. Same keys as `en`; informal "ты", as is usual in casual games. */
export const ru: Messages = {
    hud: {
        level: "Уровень {{level}}",
        max: "МАКС",
        openMenu: "Открыть меню",
        closeMenu: "Закрыть меню",
    },
    world: {
        store: "Сложить",
        take: "Взять",
        full: "ПОЛНО",
        storageFull: "Склад полон",
        noFish: "Нет рыбы",
        market: "Рынок",
    },
    areaUnlocked: {
        title: "Новая территория!",
        subtitle: "Дом построен. Лес открыт!",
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

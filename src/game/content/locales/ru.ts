import type { Messages } from "./en";

/** Russian text. Same keys as `en`; informal "ты", as is usual in casual games. */
export const ru: Messages = {
    hud: {
        max: "МАКС",
        openMenu: "Открыть меню",
        closeMenu: "Закрыть меню",
    },
    world: {
        full: "ПОЛНО",
        fainted: "НОКАУТ!",
        storageFull: "Склад полон",
        noStock: "Нет товара",
        market: "Рынок",
        build: "Стройка",
        grill: "Гриль",
        cannery: "Консервы",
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

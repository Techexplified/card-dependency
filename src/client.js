import {
  BOARD_BUTTON_CONFIG,
  MODAL_FULLSCREEN,
  TRELLO_CONFIG,
} from './config/app.js';

function initConnector() {
  if (typeof window === 'undefined' || !window.TrelloPowerUp) {
    return;
  }

  window.TrelloPowerUp.initialize(
    {
      'board-buttons': function () {
        return [
          {
            icon: BOARD_BUTTON_CONFIG.icon,
            text: BOARD_BUTTON_CONFIG.label,
            callback: function (t) {
              return t.modal({
                url: BOARD_BUTTON_CONFIG.modalUrl,
                fullscreen: MODAL_FULLSCREEN,
                height: BOARD_BUTTON_CONFIG.modalHeight,
              });
            },
          },
        ];
      },
    },
    {
      appKey: TRELLO_CONFIG.appKey,
      appName: TRELLO_CONFIG.appName,
      appAuthor: TRELLO_CONFIG.appAuthor,
    }
  );
}

initConnector();

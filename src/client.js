import {
  BOARD_BUTTON_CONFIG,
  MODAL_FULLSCREEN,
  TRELLO_CONFIG,
} from './config/app.js';
import { CARD_SECTION_CAPABILITY_CONFIG } from './config/cardSection.js';

async function openMapForThisCard(t) {
  try {
    const card = await t.card('id');
    const cardId = card?.id;
    const url = cardId
      ? `${BOARD_BUTTON_CONFIG.modalUrl}?view=map&card=${encodeURIComponent(cardId)}`
      : `${BOARD_BUTTON_CONFIG.modalUrl}?view=map`;
    return await t.modal({
      url,
      fullscreen: MODAL_FULLSCREEN,
      height: BOARD_BUTTON_CONFIG.modalHeight,
    });
  } catch {
    // Silent no-op when Trello modal or card id is unavailable.
  }
}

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
      'card-back-section': function (t) {
        return {
          title: CARD_SECTION_CAPABILITY_CONFIG.title,
          icon: new URL(
            CARD_SECTION_CAPABILITY_CONFIG.iconPath,
            window.location.href
          ).href,
          content: {
            type: 'iframe',
            url: t.signUrl(CARD_SECTION_CAPABILITY_CONFIG.url),
            height: CARD_SECTION_CAPABILITY_CONFIG.initialHeight,
          },
          action: {
            text: CARD_SECTION_CAPABILITY_CONFIG.actionText,
            callback: openMapForThisCard,
          },
        };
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

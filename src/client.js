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

function resolveAssetUrl(path) {
  try {
    return new URL(path, window.location.href).href;
  } catch {
    return path;
  }
}

function initConnector() {
  if (typeof window === 'undefined' || !window.TrelloPowerUp) {
    return;
  }

  try {
    window.TrelloPowerUp.initialize(
      {
        'board-buttons': function () {
          return [
            {
              icon: {
                dark: resolveAssetUrl(BOARD_BUTTON_CONFIG.icon.dark),
                light: resolveAssetUrl(BOARD_BUTTON_CONFIG.icon.light),
              },
              text: BOARD_BUTTON_CONFIG.label,
              callback: function (t) {
                try {
                  return Promise.resolve(
                    t.modal({
                      url: BOARD_BUTTON_CONFIG.modalUrl,
                      fullscreen: MODAL_FULLSCREEN,
                      height: BOARD_BUTTON_CONFIG.modalHeight,
                    })
                  ).catch(function () {});
                } catch (_err) {
                  return undefined;
                }
              },
            },
          ];
        },
        'card-back-section': function (t) {
          try {
            return {
              title: CARD_SECTION_CAPABILITY_CONFIG.title,
              icon: resolveAssetUrl(CARD_SECTION_CAPABILITY_CONFIG.iconPath),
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
          } catch (_err) {
            return null;
          }
        },
      },
      {
        appKey: TRELLO_CONFIG.appKey,
        appName: TRELLO_CONFIG.appName,
        appAuthor: TRELLO_CONFIG.appAuthor,
      }
    );
  } catch (_err) {
    // Silent no-op if connector initialization fails.
  }
}

initConnector();

"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, Check, Send } from "lucide-react";
import AdvanceButton from "@/components/AdvanceButton";
import {
  RECOMMENDATION_CONTENT,
  type ChoiceCode,
  type GoodsKey,
} from "@/config/content";
import {
  clearRecommendationLogs,
  readChoice,
  readRecommendationLogs,
  readRecommendationState,
  saveChoice,
  saveRecommendationLogs,
  saveRecommendationState,
} from "@/lib/study-events";

type Props = {
  goods: GoodsKey;
  remind: 0 | 1;
};

type DialogueState = {
  sent: boolean;
  replyShown: boolean;
};

const REPLY_DELAY_MS = 900;

export default function RecommendationChat({ goods, remind }: Props) {
  const [state, setState] = useState<DialogueState>(() => {
    const persisted = readRecommendationState();
    return {
      sent: Boolean(persisted.taskSentAt),
      replyShown: Boolean(persisted.replyShownAt),
    };
  });
  const [typing, setTyping] = useState(() => {
    const persisted = readRecommendationState();
    return Boolean(persisted.taskSentAt && !persisted.replyShownAt);
  });
  const [choice, setChoice] = useState<ChoiceCode | null>(() => readChoice());
  const sendingRef = useRef(false);
  const replyRef = useRef<HTMLDivElement | null>(null);

  const productGroup = RECOMMENDATION_CONTENT.products[goods];
  const presetMessage = RECOMMENDATION_CONTENT.presetMessage[goods];
  const replyText =
    remind === 1
      ? RECOMMENDATION_CONTENT.reply.remind
      : RECOMMENDATION_CONTENT.reply.plain;

  const appendReplyIfNeeded = () => {
    const entries = readRecommendationLogs();
    if (!entries.some((entry) => entry.event === "assistant_reply_shown")) {
      saveRecommendationLogs([
        ...entries,
        {
          event: "assistant_reply_shown",
          timestamp: new Date().toISOString(),
        },
      ]);
    }
  };

  useEffect(() => {
    if (state.sent && !state.replyShown) {
      const timer = window.setTimeout(() => {
        appendReplyIfNeeded();
        const persisted = readRecommendationState();
        saveRecommendationState({
          taskSentAt: persisted.taskSentAt,
          replyShownAt: new Date().toISOString(),
        });
        setTyping(false);
        setState({ sent: true, replyShown: true });
      }, REPLY_DELAY_MS);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [state.replyShown, state.sent]);

  useEffect(() => {
    if (!state.replyShown) return undefined;
    const timer = window.setTimeout(() => {
      replyRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [state.replyShown]);

  const sendTask = () => {
    if (sendingRef.current || state.sent || typing) return;
    sendingRef.current = true;
    clearRecommendationLogs();
    const sentTimestamp = new Date().toISOString();
    saveRecommendationLogs([{ event: "task_sent", timestamp: sentTimestamp }]);
    saveRecommendationState({
      taskSentAt: sentTimestamp,
      replyShownAt: undefined,
    });
    setTyping(true);
    setState({ sent: true, replyShown: false });
  };

  const choose = (next: ChoiceCode) => {
    setChoice(next);
    saveChoice(next);
  };

  const logQuestionnaireStart = () => {
    const entries = readRecommendationLogs();
    if (!entries.some((entry) => entry.event === "questionnaire_started")) {
      saveRecommendationLogs([
        ...entries,
        {
          event: "questionnaire_started",
          timestamp: new Date().toISOString(),
        },
      ]);
    }
  };

  const nextButtonLabel = choice
    ? RECOMMENDATION_CONTENT.choiceButtonTemplate.replace("{choice}", choice)
    : RECOMMENDATION_CONTENT.choiceRequired;

  return (
    <section className="chat-panel" aria-label="购物助手对话">
      <div className="chat-head">
        <span className="chat-avatar" aria-hidden>
          <Bot size={18} />
        </span>
        <div>
          <strong>购物助手</strong>
          <span>商品推荐对话</span>
        </div>
      </div>

      <div className="chat-messages" aria-live="polite">
        {state.sent ? (
          <div className="chat-row chat-row-user">
            <div className="chat-bubble chat-bubble-user">{presetMessage}</div>
          </div>
        ) : null}

        {state.replyShown ? (
          <div className="chat-row chat-row-assistant" ref={replyRef}>
            <div className="chat-bubble chat-bubble-assistant">
              <p className="assistant-reply-text">{replyText}</p>
              <h2 className="product-choice-prompt" id="product-choice-prompt">
                {RECOMMENDATION_CONTENT.choicePrompt}
              </h2>
              <div className="product-context">
                <strong>{productGroup.category}</strong>
                <span>{productGroup.priceSize}</span>
              </div>
              <div
                className="chat-product-grid"
                role="radiogroup"
                aria-labelledby="product-choice-prompt"
              >
                {productGroup.items.map((item) => {
                  const selected = choice === item.code;
                  return (
                    <label
                      key={item.code}
                      className={`product-card chat-product-card selectable-product ${
                        selected ? "selected" : ""
                      }`}
                    >
                      <input
                        type="radio"
                        name="product-choice"
                        value={item.code}
                        checked={selected}
                        onChange={() => choose(item.code)}
                        className="product-radio"
                      />
                      <span className="product-card-head">
                        <strong>{item.name}</strong>
                        <span className="product-check" aria-hidden>
                          <Check size={15} />
                        </span>
                      </span>
                      <dl className="product-attrs">
                        {item.values.map((value, index) => (
                          <div className="product-attr-row" key={productGroup.attributeLabels[index]}>
                            <dt>{productGroup.attributeLabels[index]}</dt>
                            <dd>{value}</dd>
                          </div>
                        ))}
                      </dl>
                    </label>
                  );
                })}
              </div>
              <div className="chat-actions">
                <AdvanceButton
                  api="/api/advance"
                  label={nextButtonLabel}
                  fromStep="recommendation"
                  disabled={!choice}
                  onBeforeAdvance={logQuestionnaireStart}
                />
              </div>
            </div>
          </div>
        ) : typing ? (
          <div className="chat-row chat-row-assistant">
            <div className="chat-bubble chat-bubble-assistant chat-typing">
              <span className="typing-dots" aria-hidden>
                <i />
                <i />
                <i />
              </span>
              {RECOMMENDATION_CONTENT.loading}
            </div>
          </div>
        ) : null}
      </div>

      {!state.sent ? (
        <div className="chat-composer">
          <div className="preset-message-card" aria-label="预设购物需求">
            <p>{presetMessage}</p>
          </div>
          <button type="button" className="btn-primary chat-send-demand" onClick={sendTask}>
            <Send size={17} aria-hidden />
            <span>{RECOMMENDATION_CONTENT.sendButton}</span>
          </button>
        </div>
      ) : null}
    </section>
  );
}

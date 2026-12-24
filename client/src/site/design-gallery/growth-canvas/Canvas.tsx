import { useReducer, useState } from 'react';
import {
  ArrowDownRight, ArrowRight, BadgeCheck, Check, ChevronRight, CircleDot, GitBranch, Gift,
  MousePointer2, PlaySquare, RotateCcw, ShoppingCart,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { canvasReducer, goalChannels, initialCanvas, type CanvasState } from './canvasState';
import { goals, type GrowthCopy } from './copy';
import { Tabs } from './controls';
import { channelArt, runner } from './media';
import type { RefinementCopy } from './refinementCopy';
import './canvas.css';

const stages = ['signal', 'decision', 'action'] as const;
type Stage = (typeof stages)[number];
const goalIcon = { recovery: ShoppingCart, social: PlaySquare, loyalty: Gift, onsite: MousePointer2 };

function MessagePreview({ copy, labels, state }: { copy: GrowthCopy; labels: RefinementCopy['hero']; state: CanvasState }) {
  const { goal, channel, complete } = state;
  const story = copy.stories[goal];

  return <article className="gc-artifact" data-channel={channel} data-goal={goal}>
    <header><span><img src={channelArt[channel]} alt="" width="17" height="17" />{copy.channels[channel]}</span>
      <small>{copy.preview}</small></header>
    {channel === 'email' && (goal === 'loyalty' ? <div className="gc-birthday">
      <Gift size={23} aria-hidden /><span>{copy.safari}</span><strong>{story.title}</strong><p>{story.message}</p>
    </div> : <div className="gc-mail">
      <div className="gc-envelope"><span>{labels.to} <b>{labels.unopened}</b></span>
        <span>{copy.subject} <b>{story.title}</b></span></div>
      <div className="gc-email-body"><img src={runner} alt="" width="640" height="304" decoding="async" />
        <div><b>{copy.safari}</b><p>{story.message}</p></div></div>
    </div>)}
    {channel === 'sms' && <div className="gc-phone-message">
      <span>{copy.safari} <small>{copy.now}</small></span><p>{story.compact}</p>
    </div>}
    {channel === 'whatsapp' && <div className="gc-whatsapp"><div>
      <b>{copy.safari}</b><p>{story.message}</p><small>{copy.now} <Check size={12} aria-hidden /></small>
    </div></div>}
    {channel === 'push' && <div className="gc-browser-push"><span>{labels.site} · {copy.now}</span>
      <strong>{story.title}</strong><p>{story.message}</p>
    </div>}
    {(channel === 'instagram' || channel === 'facebook') && <div className="gc-social-thread">
      <div className="gc-social-source"><img src={runner} alt="" width="640" height="304" /><span>{labels.interest}</span></div>
      <p>{story.title}</p><div><small>{labels.type}</small><p>{story.message}</p></div>
    </div>}
    {channel === 'popup' && <div className="gc-popup-art" data-complete={complete}>
      <div className="gc-store-address"><span />{labels.site}</div>
      <div className="gc-store-hero"><img src={runner} alt="" width="640" height="304" />
        <div>{complete ? <><BadgeCheck size={19} aria-hidden /><strong>{story.result}</strong></>
          : <><strong>{story.title}</strong><p>{story.compact}</p></>}</div>
      </div>
    </div>}
  </article>;
}

export function Canvas({ copy, labels }: { copy: GrowthCopy; labels: RefinementCopy['hero'] }) {
  const [state, dispatch] = useReducer(canvasReducer, initialCanvas);
  const [stage, setStage] = useState<Stage>('decision');
  const story = copy.stories[state.goal];
  const note = stage === 'action'
    ? labels.delivery[state.channel]
    : labels.explain[state.goal][stage];
  const Signal = goalIcon[state.goal];

  return <section className="gc-hero" aria-labelledby="gc-headline" data-block="canvas">
    <div className="gc-container gc-hero-grid">
      <div className="gc-hero-copy">
        <p className="gc-kicker"><span className="gc-tick" />{copy.category}</p>
        <h1 id="gc-headline">{copy.headline.map((line, i) => <span key={line} data-last={i === 2}>{line}{' '}</span>)}</h1>
        <p className="gc-proposition">{copy.proposition}</p>
        <div className="gc-actions"><Link className="gc-primary" to="#experience">{copy.try}<ArrowRight size={18} aria-hidden /></Link>
          <Link className="gc-secondary" to="#engage">{copy.explore}<ArrowRight size={16} aria-hidden /></Link></div>
      </div>
      <div className="gc-canvas" data-scenario={state.goal} data-complete={state.complete} data-stage={stage}>
        <div className="gc-canvas-bar"><span><GitBranch size={17} aria-hidden />{labels.canvas}</span><small>{copy.demo}</small></div>
        <Tabs items={goals} selected={state.goal} onSelect={(goal) => { dispatch({ type: 'goal', goal }); setStage('decision'); }} label={copy.goal} prefix="gc-goal">
          {(goal) => copy.stories[goal].tab}
        </Tabs>
        <div className="gc-canvas-panel" role="tabpanel" id="gc-goal-panel" aria-labelledby={`gc-goal-${state.goal}`}>
          <div className="gc-journey-chain" key={state.goal}>
            <div className="gc-signal-node">
              <span className="gc-signal-icon"><Signal size={21} aria-hidden /></span>
              <button className="gc-step" type="button" aria-pressed={stage === stages[0]} onClick={() => setStage(stages[0])}>{labels.signal}</button>
              <strong>{state.channel === 'facebook' ? copy.facebookEvent : story.signal}</strong>
              <p>{state.channel === 'facebook' ? copy.facebookSignal : story.context}</p>
            </div>
            <div className="gc-decision-node">
              <button className="gc-step" type="button" aria-pressed={stage === stages[1]} onClick={() => setStage(stages[1])}><GitBranch size={16} aria-hidden />{labels.decision}</button>
              <strong>{story.rule}</strong>
              <ol>{labels.check[state.goal].map((step, index) => <li key={step}>
                {index === 2 ? <ChevronRight size={13} aria-hidden /> : <Check size={13} aria-hidden />}{state.complete && index === 2 ? labels.blocked : step}
              </li>)}</ol>
            </div>
            <div className="gc-delivery">
              <button className="gc-step gc-channel-title" type="button" aria-pressed={stage === stages[2]} onClick={() => setStage(stages[2])}>{labels.action}<ArrowDownRight aria-hidden size={14} /></button>
              <MessagePreview key={state.channel} copy={copy} labels={labels} state={state} />
            </div>
          </div>
          {goalChannels[state.goal].length > 1 && <div className="gc-channels" role="group" aria-label={copy.channel}>
            {goalChannels[state.goal].map((channel) => <button type="button" key={channel} aria-pressed={channel === state.channel}
              onClick={() => { dispatch({ type: 'channel', channel }); setStage('action'); }}><img src={channelArt[channel]} alt="" width="16" height="16" />{copy.channels[channel]}</button>)}
          </div>}
          <div className="gc-route-note" role="status">
            <p key={note}><span aria-hidden />{note}</p>
          </div>
          <div className="gc-outcome">
            <span className="gc-outcome-icon">{state.complete ? <BadgeCheck size={22} aria-hidden /> : <CircleDot size={19} aria-hidden />}</span>
            <div className="gc-outcome-text" role="status">
              <small>{state.complete ? labels.completed : labels.possible}</small><b>{state.complete ? story.result : labels.forecast[state.goal]}</b>
              {state.complete && <p>{story.complete}</p>}
            </div>
            <button type="button" className="gc-outcome-action"
              onClick={() => dispatch({ type: state.complete ? 'reset' : 'simulate' })}>
              {state.complete ? <>{labels.done}<RotateCcw size={16} aria-hidden /></>
                : <>{labels.next[state.goal]}<ArrowRight size={16} aria-hidden /></>}
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>;
}

import React, { useState, useEffect } from 'react';
import { X, ChevronLeft, ChevronRight, MousePointer2, Layers, PackageOpen, ArrowDownToLine, Snowflake, Play } from 'lucide-react';

const STORAGE_KEY = 'dhruva_setu_onboarded_v2';

/**
 * A short guide for a first visit: six things to try, one at a time, each with a button that does it.
 * It sits in a corner and never covers the buoy.
 */
export default function OnboardingTutorial({
  isOpen,
  onClose,
  onChangeCamera,
  onChangeSeason,
  onCast,
  sceneInfo = null,
  onStartSlideshow
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (isOpen) setIndex(0);
  }, [isOpen]);

  if (!isOpen) return null;

  const castAllowed = sceneInfo ? sceneInfo.castAllowed : true;
  const steps = [
    {
      icon: MousePointer2,
      title: 'Look around',
      text: 'Drag to turn the view and scroll to come closer. The strip at the bottom has seven views; keys 1 to 7 choose them.',
      action: 'Show the buoy',
      run: () => onChangeCamera && onChangeCamera('buoy'),
    },
    {
      icon: Layers,
      title: 'Pick a part',
      text: 'Click any part of the buoy. A card says what it is for, how far it has come, and the figures our project file gives for it.',
      action: 'Go under water',
      run: () => onChangeCamera && onChangeCamera('keel'),
    },
    {
      icon: PackageOpen,
      title: 'Open the hull',
      text: '“Open hull” lifts the lid, the hood of the winch and the deck with the electronics. View 4 shows the same on the bench, close to the board.',
      action: 'Show the electronics',
      run: () => onChangeCamera && onChangeCamera('electronics'),
    },
    {
      icon: ArrowDownToLine,
      title: 'Cast the pod',
      text: castAllowed
        ? '“Cast” lowers the pod until its probes are 10 m down and brings it back. A real cast takes three minutes each way; here it runs ten times faster.'
        : `In this scene the buoy will not cast. ${sceneInfo.reason} Choose summer to see a cast.`,
      action: castAllowed ? 'Cast now' : 'Switch to summer',
      run: () => {
        if (castAllowed) {
          if (onCast) onCast();
          if (onChangeCamera) onChangeCamera('ctd');
        } else if (onChangeSeason) {
          onChangeSeason('summer');
        }
      },
    },
    {
      icon: Snowflake,
      title: 'Change the season',
      text: 'Every visit draws its own weather. Winter closes the pack: the buoy goes into its ice state, keeps the pod home and reports once a day.',
      action: 'Show winter',
      run: () => {
        if (onChangeSeason) onChangeSeason('winter');
        if (onChangeCamera) onChangeCamera('wide');
      },
    },
    {
      icon: Play,
      title: 'The slide show',
      text: 'Seven slides in two and a half minutes: the task, the hull, the electronics, the pod, the ice rule, the idea with the seals, and what we build first.',
      action: 'Start the slide show',
      run: () => {
        finish();
        if (onStartSlideshow) setTimeout(onStartSlideshow, 150);
      },
    },
  ];

  function finish() {
    try {
      localStorage.setItem(STORAGE_KEY, 'true');
    } catch {
      // A browser that keeps nothing simply shows the invitation again next time.
    }
    onClose();
  }

  const step = steps[index];
  const StepIcon = step.icon;
  const last = index === steps.length - 1;

  return (
    <aside className="guide" role="dialog" aria-label="A short guide">
      <header className="guide-head">
        <span className="guide-count">
          {index + 1} / {steps.length}
        </span>
        <span className="guide-heading">A short guide</span>
        <button type="button" className="guide-close" onClick={finish} aria-label="Close the guide" title="Close the guide">
          <X size={15} />
        </button>
      </header>

      <div className="guide-body">
        <div className="guide-icon">
          <StepIcon size={18} aria-hidden="true" />
        </div>
        <div>
          <h3 className="guide-title">{step.title}</h3>
          <p className="guide-text">{step.text}</p>
        </div>
      </div>

      <footer className="guide-foot">
        <button type="button" className="guide-step" onClick={() => setIndex(index - 1)} disabled={index === 0} aria-label="Back">
          <ChevronLeft size={15} />
        </button>
        <button type="button" className="guide-action" onClick={step.run}>
          {step.action}
        </button>
        {last ? (
          <button type="button" className="guide-step guide-done" onClick={finish}>
            Done
          </button>
        ) : (
          <button type="button" className="guide-step" onClick={() => setIndex(index + 1)} aria-label="Next">
            <ChevronRight size={15} />
          </button>
        )}
      </footer>
    </aside>
  );
}

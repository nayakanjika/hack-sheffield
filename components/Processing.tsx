"use client";

import { useEffect, useRef, useState } from "react";

const STEPS = [
  "Reading the words on the page",
  "Working out what it means",
  "Checking for anything unusual",
];

const STEP_INTERVAL_MS = 2500;
const SLOW_AFTER_MS = 20_000;

type StepState = "done" | "current" | "waiting";

const stateText: Record<StepState, string> = {
  done: "Done",
  current: "In progress",
  waiting: "Waiting",
};

const stateIcon: Record<StepState, string> = {
  done: "✓",
  current: "●",
  waiting: "○",
};

/** Shown while a letter is being read. Steps advance on a timer; the last one stays until the parent unmounts this. */
export default function Processing() {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [current, setCurrent] = useState(0);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    headingRef.current?.focus();

    const stepTimer = window.setInterval(() => {
      setCurrent((step) => Math.min(step + 1, STEPS.length - 1));
    }, STEP_INTERVAL_MS);
    const slowTimer = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS);

    return () => {
      window.clearInterval(stepTimer);
      window.clearTimeout(slowTimer);
    };
  }, []);

  return (
    <section className="processing" aria-labelledby="processing-heading">
      <h2 id="processing-heading" ref={headingRef} tabIndex={-1}>
        Reading your letter…
      </h2>

      <div className="pulse" aria-hidden="true" />

      <ol className="steps">
        {STEPS.map((label, index) => {
          const state: StepState =
            index < current ? "done" : index === current ? "current" : "waiting";
          return (
            <li key={label} className={`step step-${state}`}>
              <span className="step-icon" aria-hidden="true">
                {stateIcon[state]}
              </span>
              <span>
                {label} <span className="step-state">({stateText[state]})</span>
              </span>
            </li>
          );
        })}
      </ol>

      <p className="visually-hidden" aria-live="polite">
        {`Step ${current + 1} of ${STEPS.length}: ${STEPS[current]}`}
      </p>

      <p className="muted">This usually takes under a minute. You can keep this screen open.</p>
      <p aria-live="polite">{slow ? "Still working. Thanks for waiting." : ""}</p>
    </section>
  );
}

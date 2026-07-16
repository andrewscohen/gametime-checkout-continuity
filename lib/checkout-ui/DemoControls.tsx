"use client";

import { CHECKOUT_TEST_IDS } from "./testids";

type DemoControlItem = {
  testid: string;
  label: string;
  event: string;
  accentClassName?: string;
  // Per-item disable on top of the shared flag, e.g. everything except reset
  // while the session is expired.
  disabled?: boolean;
};

type DemoControlsProps = {
  items: DemoControlItem[];
  disabled: boolean;
  onSimulate: (event: string) => void | Promise<void>;
  sectionClassName: string;
  gridClassName: string;
  heading: string;
  headingClassName: string;
  buttonBaseClassName: string;
  description?: string;
  descriptionClassName?: string;
  ariaLabelledBy?: string;
};

export default function DemoControls({
  items,
  disabled,
  onSimulate,
  sectionClassName,
  gridClassName,
  heading,
  headingClassName,
  buttonBaseClassName,
  description,
  descriptionClassName,
  ariaLabelledBy,
}: DemoControlsProps) {
  return (
    <section data-testid={CHECKOUT_TEST_IDS.demoControls} aria-labelledby={ariaLabelledBy} className={sectionClassName}>
      {description ? (
        <div>
          <h2 id={ariaLabelledBy} className={headingClassName}>
            {heading}
          </h2>
          <p className={descriptionClassName}>{description}</p>
        </div>
      ) : (
        <h2 id={ariaLabelledBy} className={headingClassName}>
          {heading}
        </h2>
      )}
      <div className={gridClassName}>
        {items.map((item) => (
          <button
            // Web and mobile share this component, but only mobile needs per-button accent classes.
            className={item.accentClassName ?? buttonBaseClassName}
            data-testid={item.testid}
            disabled={disabled || item.disabled}
            key={item.event}
            onClick={() => void onSimulate(item.event)}
            type="button"
          >
            {item.label}
          </button>
        ))}
      </div>
    </section>
  );
}

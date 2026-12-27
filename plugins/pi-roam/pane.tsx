import { createPortal } from '@earendil-works/pi-roam/v1/web';
import { useState, useRef, useLayoutEffect, type ReactNode } from 'react';
import { managerCss } from './generated/studio.js';

// The library and project manager share controls without leaking styles into Pi.
export function CarnyPane({ manager, children }: { manager?: boolean; children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null);
  const [root, setRoot] = useState<ShadowRoot>();
  useLayoutEffect(() => {
    const element = host.current!;
    const shadow = element.shadowRoot ?? element.attachShadow({ mode: 'open' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(managerCss);
    shadow.adoptedStyleSheets = [sheet];
    setRoot(shadow);
  }, []);
  return (
    <div
      ref={host}
      data-carny-manager={manager ? '' : undefined}
      data-carny-library={manager ? undefined : ''}
      style={{
        flex: '1 1 0',
        minHeight: 240,
        minWidth: 0,
        height: '100%',
        overflow: 'auto',
        containerType: 'inline-size',
      }}
    >
      {root && createPortal(children, root)}
    </div>
  );
}

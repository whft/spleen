import React from 'react';

export function useIdeSpaceMount(effect: () => void): void {
  const ref = React.useRef(effect);
  ref.current = effect;
  React.useEffect(() => {
    ref.current();
  }, []);
}

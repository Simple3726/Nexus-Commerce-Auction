import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Synchronous single-flight submit guard hook.
 * Uses a synchronous ref lock (`inFlightRef`) so rapid double-clicks within the same
 * render frame (<16ms) are strictly blocked before React state re-renders.
 *
 * @param {Function} submitFn - Async or sync submit handler
 * @returns {{
 *   isSubmitting: boolean,
 *   execute: Function,
 *   wrapSubmit: Function,
 *   reset: Function
 * }}
 */
export function useAsyncSubmit(submitFn) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);
  const submitFnRef = useRef(submitFn);

  useEffect(() => {
    submitFnRef.current = submitFn;
  }, [submitFn]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const reset = useCallback(() => {
    inFlightRef.current = false;
    if (mountedRef.current) {
      setIsSubmitting(false);
    }
  }, []);

  const execute = useCallback(async (...args) => {
    if (inFlightRef.current) {
      return undefined;
    }
    if (typeof submitFnRef.current !== 'function') {
      return undefined;
    }

    inFlightRef.current = true;
    if (mountedRef.current) {
      setIsSubmitting(true);
    }

    try {
      return await submitFnRef.current(...args);
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setIsSubmitting(false);
      }
    }
  }, []);

  return {
    isSubmitting,
    execute,
    wrapSubmit: execute,
    reset,
  };
}

export default useAsyncSubmit;

"use client";

import { useLayoutEffect, useRef, type TextareaHTMLAttributes } from "react";

/** Mehrzeiliges Textfeld, das mit seinem Inhalt wächst (lange Tätigkeitsbeschreibungen bleiben lesbar). */
export function AutoTextarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [props.value]);

  return <textarea ref={ref} rows={1} {...props} />;
}

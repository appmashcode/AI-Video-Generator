"use client";

import type { ComponentProps } from "react";

/** A submit button that asks "are you sure?" before the form is sent. */
export function ConfirmButton({ message, onClick, ...props }: ComponentProps<"button"> & { message: string }) {
  return (
    <button
      type="submit"
      {...props}
      onClick={(event) => {
        if (!window.confirm(message)) event.preventDefault();
        onClick?.(event);
      }}
    />
  );
}

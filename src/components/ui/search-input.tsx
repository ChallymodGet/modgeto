"use client";

import { Search } from "lucide-react";
import { FormField } from "./form-field";
import { Input } from "./input";

type SearchInputProps = {
  /** Accessible label. Hidden visually: the placeholder and icon carry the meaning on screen. */
  label: string;
  placeholder?: string;
  value: string;
  onValueChange: (value: string) => void;
  className?: string;
};

/** A labelled search field with a leading search icon, used to filter lists. */
function SearchInput({ label, placeholder, value, onValueChange, className }: SearchInputProps) {
  return (
    <FormField label={label} hideLabel className={className}>
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-foreground-muted"
        />
        <Input
          type="search"
          placeholder={placeholder}
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          className="pl-9"
        />
      </div>
    </FormField>
  );
}

export { SearchInput };
export type { SearchInputProps };

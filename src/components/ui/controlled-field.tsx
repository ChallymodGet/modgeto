"use client";

import type { ReactNode } from "react";
import {
  Controller,
  type Control,
  type ControllerRenderProps,
  type FieldPath,
  type FieldValues,
} from "react-hook-form";
import { FormField, type FormFieldProps } from "./form-field";

type ControlledFieldProps<T extends FieldValues, N extends FieldPath<T>, Out = T> = Omit<
  FormFieldProps,
  "children" | "error" | "name"
> & {
  /** Forms whose schema transforms values (text to number, say) pass their output type as `Out`. */
  control: Control<T, unknown, Out>;
  name: N;
  children: (field: ControllerRenderProps<T, N>) => ReactNode;
};

/**
 * A React Hook Form field inside a FormField: wires the value and shows the
 * field's validation error under the control.
 */
function ControlledField<T extends FieldValues, N extends FieldPath<T>, Out = T>({
  control,
  name,
  children,
  ...fieldProps
}: ControlledFieldProps<T, N, Out>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <FormField {...fieldProps} error={fieldState.error?.message}>
          {children(field)}
        </FormField>
      )}
    />
  );
}

export { ControlledField };
export type { ControlledFieldProps };

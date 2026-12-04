import { Check, Circle, Eye, EyeOff } from 'lucide-react';
import { useState, type ComponentProps } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { PASSWORD_RULES } from '@shared/schemas';
import { Button } from '@/components/ui/button';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

/** A password input with an eye button that shows or hides what was typed. */
export function PasswordInput({ className, ...props }: Omit<ComponentProps<typeof Input>, 'type'>) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={visible ? 'text' : 'password'} className={cn('pr-11', className)} />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="absolute inset-y-0 right-0 h-10 text-muted-foreground hover:bg-transparent hover:text-foreground"
        aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        aria-pressed={visible}
        onClick={() => setVisible((v) => !v)}
        disabled={props.disabled}
      >
        {visible ? <EyeOff /> : <Eye />}
      </Button>
    </div>
  );
}

/**
 * "Contraseña" and "Repetir contraseña" for a sign-up form (fields `password` and `confirmPassword`).
 * The rules tick as the person types, and the second field says live whether both match; the form's
 * own errors (on blur or submit) take over when there are any.
 */
export function NewPasswordFields() {
  const { control, trigger, getFieldState, formState } = useFormContext<{ password: string; confirmPassword: string }>();
  const [password = '', confirmPassword = ''] = useWatch({ control, name: ['password', 'confirmPassword'] });
  const matches = password !== '' && password === confirmPassword;
  // Typing the repeat: it can still match while it's the start of the password.
  const mismatch = confirmPassword !== '' && !matches && !password.startsWith(confirmPassword);

  return (
    <>
      <FormField
        control={control}
        name="password"
        render={({ field, fieldState }) => {
          const ruleError = PASSWORD_RULES.some((rule) => rule.error === fieldState.error?.message);
          return (
            <FormItem>
              <FormLabel>Contraseña</FormLabel>
              <FormControl>
                <PasswordInput
                  {...field}
                  autoComplete="new-password"
                  onChange={(e) => {
                    field.onChange(e);
                    // Keep "Repetir contraseña" honest when the first one changes after it was filled.
                    if (getFieldState('confirmPassword', formState).isTouched) void trigger('confirmPassword');
                  }}
                />
              </FormControl>
              <ul className="space-y-1 text-sm" aria-label="Requisitos de la contraseña">
                {PASSWORD_RULES.map((rule) => {
                  const ok = rule.test(password);
                  return (
                    <li key={rule.label} className={cn('flex items-center gap-1.5', ok ? 'text-success-foreground' : ruleError ? 'text-destructive' : 'text-muted-foreground')}>
                      {ok ? <Check className="size-3.5" /> : <Circle className="size-2" />}
                      {rule.label}
                      <span className="sr-only">{ok ? '(cumplido)' : '(pendiente)'}</span>
                    </li>
                  );
                })}
              </ul>
              {!ruleError && <FormMessage />}
            </FormItem>
          );
        }}
      />
      <FormField
        control={control}
        name="confirmPassword"
        render={({ field, fieldState }) => (
          <FormItem>
            <FormLabel>Repetir contraseña</FormLabel>
            <FormControl><PasswordInput {...field} autoComplete="new-password" /></FormControl>
            {fieldState.error ? (
              <FormMessage />
            ) : matches ? (
              <p className="flex items-center gap-1.5 text-sm text-success-foreground" aria-live="polite"><Check className="size-3.5" /> Las contraseñas coinciden</p>
            ) : mismatch ? (
              <p className="text-sm text-destructive" aria-live="polite">Las contraseñas no coinciden</p>
            ) : null}
          </FormItem>
        )}
      />
    </>
  );
}

import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Truck, Lock, Mail, ShieldCheck } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useAuthStore } from "@/stores/auth.store";
import { Button } from "@/components/ui/button";
import { Input, FieldError, Label } from "@/components/ui/input";

const schema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
});
type FormValues = z.infer<typeof schema>;

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const setSession = useAuthStore((state) => state.setSession);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    setError(null);
    try {
      const session = await api.login(values);
      setSession(session);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from !== "/login" ? from : "/dashboard", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to sign in right now");
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden flex-col justify-between bg-sidebar p-10 text-white lg:flex">
        <div className="flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-primary">
            <Truck className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-semibold">Food Logistics Platform</p>
            <p className="text-[11px] text-sidebar-muted">Commerce · Distribution · Freight</p>
          </div>
        </div>
        <div className="max-w-md">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight">
            One console for food commerce, wholesale distribution and freight.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-sidebar-muted">
            Orders, factory truck bookings, live GPS tracking, partner payouts and GST invoicing — every operation is backed
            by a single centralized API and realtime event stream.
          </p>
          <div className="mt-8 grid grid-cols-2 gap-3 text-xs">
            {[
              "B2C & B2B order management",
              "Live fleet tracking",
              "Partner KYC & payouts",
              "GST invoicing",
            ].map((item) => (
              <div key={item} className="flex items-center gap-2 rounded-md bg-white/5 px-3 py-2">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                {item}
              </div>
            ))}
          </div>
        </div>
        <p className="text-[11px] text-sidebar-muted">Role-based access · Audit trails · Centralized pricing engine</p>
      </div>

      <div className="flex items-center justify-center bg-white px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-primary text-white">
              <Truck className="h-5 w-5" />
            </span>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Sign in</h2>
          <p className="mt-1 text-sm text-muted-foreground">Use your staff account to access the operations console.</p>

          <form className="mt-7 space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
            <div>
              <Label htmlFor="email">Email address</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input id="email" type="email" autoComplete="email" placeholder="you@company.com" className="pl-9" {...register("email")} />
              </div>
              <FieldError message={errors.email?.message} />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input id="password" type="password" autoComplete="current-password" placeholder="••••••••" className="pl-9" {...register("password")} />
              </div>
              <FieldError message={errors.password?.message} />
            </div>

            {error ? <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div> : null}

            <Button type="submit" className="w-full" loading={isSubmitting}>
              Sign in
            </Button>
          </form>

          <div className="mt-8 rounded-lg border bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
            <p className="font-semibold text-slate-800">Seeded local accounts</p>
            <p className="mt-1">admin@foodlogistics.local · Admin@12345 (Super Admin)</p>
            <p>ops@foodlogistics.local · Operations@12345</p>
            <p className="mt-1 text-slate-500">Change these credentials before any production deployment.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";
import { Toaster as Sonner } from "sonner";

// what just happened, in a dark pill at the bottom. on a phone it stands above the menu
export function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      mobileOffset={{ bottom: 92, left: 16, right: 16 }}
      toastOptions={{
        className: "!rounded-[20px] !border-0 !bg-ink !px-5 !py-4 !font-sans !text-[15.5px] !font-semibold !leading-[1.35] !text-on-ink",
        descriptionClassName: "!font-medium !text-on-ink/75",
        classNames: { actionButton: "!h-9 !rounded-full !bg-on-ink !px-4 !text-[15px] !font-semibold !text-ink" },
      }}
    />
  );
}

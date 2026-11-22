
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
    Home,
    Search,
    User,
    MessageCircleQuestionMark,
} from "lucide-react";

import { cn } from "@/lib/utils";

const navItems = [
    {
        label: "Home",
        href: "/",
        icon: Home,
    },
    {
        label: "Directory",
        href: "/directory",
        icon: Search,
    },
    {
        label: "Quiz",
        href: "/quiz",
        icon: MessageCircleQuestionMark,
    },
    {
        label: "Profile",
        href: "/profile",
        icon: User,
    },
];

export function Navbar() {
    const pathname = usePathname();

    return (
        <nav
            aria-label="Main navigation"
            className="z-50 shrink-0 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
        >
            <div className="mx-auto flex h-16 max-w-lg items-center justify-around">
                {navItems.map((item) => {
                    const Icon = item.icon;

                    const active =
                        pathname === item.href ||
                        (item.href !== "/" &&
                            pathname.startsWith(`${item.href}/`));

                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            aria-current={active ? "page" : undefined}
                            className={cn(
                                "flex flex-col items-center justify-center gap-1",
                                "text-muted-foreground transition-colors",
                                active && "text-primary",
                            )}
                        >
                            <Icon
                                size={20}
                                strokeWidth={active ? 2.5 : 2}
                            />

                            <span className="text-[12px] font-medium">
                                {item.label}
                            </span>
                        </Link>
                    );
                })}
            </div>
        </nav>
    );
}

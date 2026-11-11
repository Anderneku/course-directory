"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
    Home,
    Search,
    Bell,
    User,
    MessageCircleQuestionMark
} from "lucide-react"

import { cn } from "@/lib/utils"

const navItems = [
    { label: "Home", href: "/", icon: Home },
    { label: "Directory", href: "/directory", icon: Search },
    { label: "Quiz", href: "/quiz", icon: MessageCircleQuestionMark },
    { label: "Profile", href: "/profile", icon: User },
]

export function Navbar() {
    const pathname = usePathname()

    return (
        <nav className=" inset-x-0 z-50 border-t bg-background/95 backdrop-blur-md">
            <div className="mx-auto flex h-16 max-w-lg items-center justify-around">
                {navItems.map((item) => {
                    const Icon = item.icon
                    const active = pathname === item.href

                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            className={cn(
                                "flex flex-col items-center justify-center gap-1",
                                "text-muted-foreground transition-colors",
                                active && "text-primary"
                            )}
                        >
                            <Icon size={21} strokeWidth={active ? 2.5 : 2} />
                            <span className="text-[10px] font-medium">
                                {item.label}
                            </span>
                        </Link>
                    )
                })}
            </div>
        </nav>
    )
}
"use client"

import Image from "next/image";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";

export function DirectoryCard() {
    return (
        <Card className="w-full max-w-[250px] shadow-2xl hover:scale-105 hover:rotate-3 transition-all ease-out cursor-pointer hover:shadow-primary shadow-black pt-0 overflow-hidden">
            <div className="relative w-full aspect-square overflow-hidden">
                <Image
                    src="/faces/me.jpg"
                    alt="Profile placeholder"
                    fill
                    className="object-cover object-[center_30%]"
                />
            </div>
            <CardHeader className="w-full flex justify-center">
                <CardTitle>Chukuneku Anderson</CardTitle>
            </CardHeader>
        </Card>
    );
}
"use client";

import Image from "next/image";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import type { Person } from "@/lib/people";

type ProfilePhotoCarouselProps = {
  photos: Person["photos"];
};

export function ProfilePhotoCarousel({ photos }: ProfilePhotoCarouselProps) {
  return (
    <Carousel className="w-full" opts={{ align: "start" }}>
      <CarouselContent>
        {photos.map((photo) => (
          <CarouselItem key={photo.src} className="basis-[85%] pl-4 sm:basis-1/2">
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl">
              <Image
                src={photo.src}
                alt={photo.alt}
                fill
                sizes="(max-width: 640px) 85vw, 50vw"
                className="object-cover"
              />
            </div>
          </CarouselItem>
        ))}
      </CarouselContent>
      {photos.length > 1 && (
        <>
          <CarouselPrevious className="left-2" />
          <CarouselNext className="right-2" />
        </>
      )}
    </Carousel>
  );
}

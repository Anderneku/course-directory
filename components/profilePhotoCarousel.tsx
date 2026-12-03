"use client";

import Image from "next/image";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import type { DirectoryPhoto } from "@/lib/data/students";

type ProfilePhotoCarouselProps = {
  photos: DirectoryPhoto[];
  studentName: string;
};

export function ProfilePhotoCarousel({
  photos,
  studentName,
}: ProfilePhotoCarouselProps) {
  return (
    <Carousel className="w-full" opts={{ align: "start" }}>
      <CarouselContent>
        {photos.map((photo, index) => (
          <CarouselItem key={photo.id} className="basis-[85%] pl-4 sm:basis-1/2">
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl">
            
              <Image
                src={photo.url}
                alt={`${studentName} additional photo ${index + 1}`}
                fill
                unoptimized
                sizes="(max-width: 640px) 85vw, 50vw"
                quality={75}
                loading={index === 0 ? "eager" : "lazy"}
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

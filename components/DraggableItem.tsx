import React, { useState, useEffect, useRef } from 'react';
import { ComponentPosition } from '../types';

interface DraggableItemProps {
  id: string;
  position: ComponentPosition;
  isEditing: boolean;
  onPositionChange: (id: string, newPos: ComponentPosition) => void;
  children: React.ReactNode;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

const DraggableItem: React.FC<DraggableItemProps> = ({ 
  id, 
  position, 
  isEditing, 
  onPositionChange, 
  children,
  containerRef
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const elementRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef({ x: 0, y: 0 }); // Mouse/Touch start
  const initialPosRef = useRef({ x: 0, y: 0 }); // Element start in %

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!isEditing || !containerRef.current) return;
    
    e.preventDefault();
    e.stopPropagation();
    
    setIsDragging(true);
    elementRef.current?.setPointerCapture(e.pointerId);
    
    dragStartRef.current = { x: e.clientX, y: e.clientY };
    initialPosRef.current = { ...position };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging || !containerRef.current) return;

    const containerRect = containerRef.current.getBoundingClientRect();
    const deltaX = e.clientX - dragStartRef.current.x;
    const deltaY = e.clientY - dragStartRef.current.y;

    // Convert delta pixels to percentage
    const deltaXPercent = (deltaX / containerRect.width) * 100;
    const deltaYPercent = (deltaY / containerRect.height) * 100;

    let newX = initialPosRef.current.x + deltaXPercent;
    let newY = initialPosRef.current.y + deltaYPercent;

    // Clamp to 0-100
    newX = Math.max(0, Math.min(100, newX));
    newY = Math.max(0, Math.min(100, newY));

    onPositionChange(id, { x: newX, y: newY });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (isDragging) {
      setIsDragging(false);
      elementRef.current?.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div
      ref={elementRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className={`absolute transition-transform duration-75 ${isEditing ? 'cursor-move z-50' : 'z-10'} touch-none`}
      style={{
        left: `${position.x}%`,
        top: `${position.y}%`,
        transform: 'translate(-50%, -50%)', // Center the element on the coordinate
      }}
    >
      <div className={`relative ${isEditing ? 'pointer-events-none' : ''}`}>
        {/* Editor Borders/Handles */}
        {isEditing && (
          <div className="absolute -inset-4 border-2 border-dashed border-titan-accent rounded-xl bg-titan-accent/10 animate-pulse z-50 flex items-start justify-start">
             <div className="bg-titan-accent text-titan-900 text-[10px] font-bold px-1 rounded-br-md">
                {id}
             </div>
          </div>
        )}
        
        {children}
      </div>
    </div>
  );
};

export default DraggableItem;
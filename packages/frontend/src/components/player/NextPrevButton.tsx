interface NextPrevButtonProps {
  direction: 'prev' | 'next';
  onClick: () => void;
}

export default function NextPrevButton({ direction, onClick }: NextPrevButtonProps) {
  return (
    <button
      className="player-control-btn"
      onClick={onClick}
      title={direction === 'prev' ? 'Previous' : 'Next'}
    >
      <span className="material-symbols-outlined">
        {direction === 'prev' ? 'skip_previous' : 'skip_next'}
      </span>
    </button>
  );
}

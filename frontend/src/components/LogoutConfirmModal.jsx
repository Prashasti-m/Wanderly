import React from 'react';
import Modal from './Modal';
import Button from './Button';

/**
 * Confirmation modal before ending the user's current Wanderly session.
 */
export default function LogoutConfirmModal({ isOpen, onClose, onConfirm, userEmail }) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Log Out of Wanderly?"
      subtitle={
        userEmail
          ? `You are currently signed in as ${userEmail}.`
          : 'Are you sure you want to end your current session?'
      }
      size="sm"
    >
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="danger" onClick={onConfirm}>
          Log Out
        </Button>
      </div>
    </Modal>
  );
}

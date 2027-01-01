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
      title="Log out of Wanderly?"
      subtitle={
        userEmail
          ? `You are signed in as ${userEmail}.`
          : 'This ends your session on this device.'
      }
      size="sm"
    >
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="danger" onClick={onConfirm}>
          Log out
        </Button>
      </div>
    </Modal>
  );
}

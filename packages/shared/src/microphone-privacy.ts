/** The only path to microphone activation is an explicit user action. Once on, it stays on
 * through a short network drop, another tab or a locked phone, so nobody is cut off while
 * speaking. It goes off when the person, a host or leaving the room turns it off.
 * The adapter owns the actual LiveKit track and permission state.
 */
export interface MicrophonePort {
  canActivate(): boolean;
  setEnabled(enabled: boolean): Promise<unknown>;
}

export class MicrophonePrivacy {
  private generation = 0;
  private activating = false;
  private readonly port: MicrophonePort;

  constructor(port: MicrophonePort) {
    this.port = port;
  }

  async activateFromUser(): Promise<void> {
    if (this.activating || !this.port.canActivate()) return;
    const generation = this.generation;
    this.activating = true;
    try {
      await this.port.setEnabled(true);
      // A permission or lifecycle change may have happened while the device opened.
      if (generation !== this.generation || !this.port.canActivate()) {
        await this.port.setEnabled(false);
      }
    } catch (error) {
      await this.port.setEnabled(false).catch(() => undefined);
      throw error;
    } finally {
      this.activating = false;
    }
  }

  async silence(): Promise<void> {
    this.generation += 1;
    await this.port.setEnabled(false);
  }
}

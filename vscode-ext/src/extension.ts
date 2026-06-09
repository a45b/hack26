import * as vscode from 'vscode';
import axios from 'axios';

export function activate(context: vscode.ExtensionContext) {
  // Register a Chat Participant for "@crm"
  const crmParticipant = vscode.chat.createChatParticipant('crmAiGateway.chatParticipant', async (request, context, response, token) => {
    try {
      const userPrompt = request.prompt;
      
      // Let the user know we're talking to the backend
      response.progress('Routing request to local CRM AI Gateway (port 5001)...');
      
      const res = await axios.post('http://localhost:5001/api/chat', {
        prompt: userPrompt
      });
      
      const result = res.data;
      let content = result.message;

      // Append table/card data simply as stringified JSON or markdown
      if (result.ui_type === 'table' && result.ui_data) {
        content += `\\n\\n**Data Table:**\\n\`\`\`json\\n${JSON.stringify(result.ui_data, null, 2)}\\n\`\`\``;
      } else if (result.ui_type === 'card' && result.ui_data) {
        content += `\\n\\n**Data Card:**\\n\`\`\`json\\n${JSON.stringify(result.ui_data, null, 2)}\\n\`\`\``;
      }

      // Output the final markdown to the Copilot Chat stream
      response.markdown(content);
    } catch (error: any) {
      response.markdown(`**Error:** Failed to connect to backend or process request. Ensure backend is running on port 5001.\\n\\nDetails: ${error.message}`);
    }
  });

  // Provide a simple icon for the participant
  crmParticipant.iconPath = new vscode.ThemeIcon('server-environment');

  context.subscriptions.push(crmParticipant);
}

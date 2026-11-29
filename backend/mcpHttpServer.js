
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
dotenv.config();

const API_BASE_URL =
  process.env.SLOTFLOW_API_URL || "http://localhost:5000";

function createMcpServer() {
  const server = new McpServer({
    name: "slotflow",
    version: "1.0.0"
  });
 

// Helper: communicate with the existing SlotFlow backend
async function apiCall(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers
    }
  });

  const result = await response.json();

  if (!response.ok || result.success === false) {
    throw new Error(result.message || `API error: ${response.status}`);
  }

  return result;
}

// Helper: format successful tool responses
function successResult(data) {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(data, null, 2)
      }
    ]
  };
}

// Helper: format errors
function errorResult(error) {
  return {
    isError: true,
    content: [
      {
        type: "text",
        text: error.message || "Something went wrong"
      }
    ]
  };
}

// 1. CHECK AVAILABILITY
server.tool(
  "check_availability",
  "Check available appointment slots for a service on a particular date.",
  {
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    serviceId: z.string().min(1)
  },
  async ({ date, serviceId }) => {
    try {
      const result = await apiCall(
        `/api/appointments/availability?date=${encodeURIComponent(date)}&serviceId=${encodeURIComponent(serviceId)}`
      );
      return successResult(result);
    } catch (error) {
      return errorResult(error);
    }
  }
);

// 2. CREATE APPOINTMENT
server.tool(
  "create_appointment",
  "Create a new appointment for a customer after checking availability.",
  {
    customerId: z.string().min(1),
    serviceId: z.string().min(1),
    startTime: z.string().datetime(),
    notes: z.string().optional()
  },
  async ({ customerId, serviceId, startTime, notes }) => {
    try {
      const result = await apiCall("/api/appointments", {
        method: "POST",
        body: JSON.stringify({
          customerId,
          serviceId,
          startTime,
          notes: notes || ""
        })
      });
      return successResult(result);
    } catch (error) {
      return errorResult(error);
    }
  }
);

// 3. GET APPOINTMENTS
server.tool(
  "get_appointments",
  "Retrieve all appointments with customer and service details.",
  {},
  async () => {
    try {
      const result = await apiCall("/api/appointments");
      return successResult(result);
    } catch (error) {
      return errorResult(error);
    }
  }
);

// 4. UPDATE APPOINTMENT
server.tool(
  "update_appointment",
  "Reschedule an appointment or update its notes.",
  {
    appointmentId: z.string().min(1),
    startTime: z.string().datetime().optional(),
    notes: z.string().optional()
  },
  async ({ appointmentId, startTime, notes }) => {
    try {
      const body = {};

      if (startTime !== undefined) body.startTime = startTime;
      if (notes !== undefined) body.notes = notes;

      const result = await apiCall(
        `/api/appointments/${encodeURIComponent(appointmentId)}`,
        {
          method: "PUT",
          body: JSON.stringify(body)
        }
      );

      return successResult(result);
    } catch (error) {
      return errorResult(error);
    }
  }
);

// 5. CANCEL APPOINTMENT
server.tool(
  "cancel_appointment",
  "Cancel an existing appointment and release its reserved time slot.",
  {
    appointmentId: z.string().min(1)
  },
  async ({ appointmentId }) => {
    try {
      const result = await apiCall(
        `/api/appointments/${encodeURIComponent(appointmentId)}/cancel`,
        {
          method: "PATCH"
        }
      );

      return successResult(result);
    } catch (error) {
      return errorResult(error);
    }
  }
);

// 6. GET CUSTOMER HISTORY
server.tool(
  "get_customer_history",
  "Retrieve a customer's appointment history, including services and booking statuses.",
  {
    customerId: z.string().min(1)
  },
  async ({ customerId }) => {
    try {
      const result = await apiCall(
        `/api/customers/${encodeURIComponent(customerId)}/history`
      );

      return successResult(result);
    } catch (error) {
      return errorResult(error);
    }
  }
);

// Return the configured MCP server
return server;
}

// Start MCP server using standard input/output transport


// Start remote MCP server using Streamable HTTP

const app = express();

app.use(cors());
app.use(express.json());

// Store active MCP sessions
const sessions = new Map();

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "SlotFlow Remote MCP Server is running"
  });
});

// Handle MCP POST requests
app.post("/mcp", async (req, res) => {
  try {
    const sessionId = req.headers["mcp-session-id"];

    let transport;

    // Reuse an existing session
    if (sessionId) {
      transport = sessions.get(sessionId);

      if (!transport) {
        return res.status(404).json({
          jsonrpc: "2.0",
          error: {
            code: -32001,
            message: "Session not found"
          },
          id: null
        });
      }
    }

    // Create a new session for initialization
    else if (isInitializeRequest(req.body)) {
      let newTransport;

      newTransport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),

        onsessioninitialized: (newSessionId) => {
          sessions.set(newSessionId, newTransport);
          console.log("New MCP session:", newSessionId);
        }
      });

      // Remove closed sessions
      newTransport.onclose = () => {
        if (newTransport.sessionId) {
          sessions.delete(newTransport.sessionId);
          console.log("MCP session closed:", newTransport.sessionId);
        }
      };

      // Create a fresh MCP server with all six tools
      const server = createMcpServer();

      await server.connect(newTransport);

      transport = newTransport;
    }

    // Reject invalid requests
    else {
      return res.status(400).json({
        jsonrpc: "2.0",
        error: {
          code: -32600,
          message: "Invalid request: initialize first"
        },
        id: null
      });
    }

    await transport.handleRequest(req, res, req.body);

  } catch (error) {
    console.error("MCP POST error:", error);

    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: "Internal MCP server error"
      });
    }
  }
});

// Handle MCP GET requests
app.get("/mcp", async (req, res) => {
  try {
    const sessionId = req.headers["mcp-session-id"];
    const transport = sessionId ? sessions.get(sessionId) : undefined;

    if (!transport) {
      return res.status(404).json({
        success: false,
        message: "Session not found"
      });
    }

    await transport.handleRequest(req, res);

  } catch (error) {
    console.error("MCP GET error:", error);

    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: "Internal MCP server error"
      });
    }
  }
});

// Handle MCP DELETE requests
app.delete("/mcp", async (req, res) => {
  try {
    const sessionId = req.headers["mcp-session-id"];
    const transport = sessionId ? sessions.get(sessionId) : undefined;

    if (!transport) {
      return res.status(404).json({
        success: false,
        message: "Session not found"
      });
    }

    await transport.handleRequest(req, res);

  } catch (error) {
    console.error("MCP DELETE error:", error);

    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: "Internal MCP server error"
      });
    }
  }
});

const PORT = process.env.PORT || process.env.MCP_PORT || 5001;

app.listen(PORT, () => {
  console.log(`SlotFlow Remote MCP Server running on port ${PORT}`);
});
